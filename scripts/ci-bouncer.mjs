import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildImage } from './build-image.mjs';
import { prepareGameAudioFixturesInContainer } from './ci-game-audio-packager.mjs';
import {
  assertGameAudioCompose,
  gameAudioFalseBindOptions,
  GAME_AUDIO_SERVICE,
} from '../game-audio/scripts/check-game-audio-compose.mjs';

assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
assert.match(
  process.env.COMPOSE_PROJECT_NAME || '',
  /^gyaruinthemix-ci-\d+-\d+$/,
);
const apiMode = process.env.CHECKOUT_MODE === 'api';
assert.ok(
  ['false', 'true'].includes(process.env.GAME_AUDIO_ENABLED || 'false'),
);
const audioEnabled = process.env.GAME_AUDIO_ENABLED === 'true';
const configOnly = process.argv.includes('--config-only');
const noBuild = process.argv.includes('--no-build');
const buildAudioOnly = process.argv.includes('--build-audio-only');
assert.ok(!(noBuild && buildAudioOnly));
assert.ok(!buildAudioOnly || audioEnabled);
const root = fileURLToPath(new URL('../', import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), 'gyaru-merged-'));
const directory = join(temporary, 'bouncer');
const project = `${process.env.COMPOSE_PROJECT_NAME}-bouncer`;
const env = {
  ...process.env,
  COMPOSE_PROFILES: [apiMode && 'checkout-api', audioEnabled && 'game-audio']
    .filter(Boolean)
    .join(','),
  GAME_AUDIO_ENABLED: String(audioEnabled),
  COMMUNITY_ENABLED: 'false',
  COMMUNITY_MODERATORS: '',
  GAME_AUDIO_SIGNING_KEY_FILE: join(temporary, 'ci_audio_signing_fixture'),
  CHECKOUT_MODE: apiMode ? 'api' : 'payment_links',
  COMPOSE_PROJECT_NAME: project,
  COMPOSE_FILE: join(directory, 'docker-compose.yml'),
  STORE_DOMAIN: 'gyaruinthemix.example',
  STORE_HOSTS: '',
  SITE_URL: 'https://gyaruinthemix.example',
  LETSENCRYPT_EMAIL: 'ci@example.test',
  GYARUINTHEMIX_WEB_IMAGE:
    process.env.CI_WEB_IMAGE || `gyaruinthemix-web:${process.env.IMAGE_TAG}`,
  GYARUINTHEMIX_API_IMAGE:
    process.env.CI_API_IMAGE || `gyaruinthemix-api:${process.env.IMAGE_TAG}`,
  GYARUINTHEMIX_GAME_AUDIO_IMAGE:
    process.env.CI_AUDIO_IMAGE ||
    `gyaruinthemix-game-audio:${process.env.GAME_AUDIO_IMAGE_TAG || process.env.IMAGE_TAG}`,
  STRIPE_MODE: 'test',
  SALES_ENABLED: 'false',
  CI_LAYOUT: 'bouncer',
};
const packagerImage =
  process.env.CI_PACKAGER_IMAGE ||
  `gyaruinthemix-game-audio-packager:${process.env.GAME_AUDIO_IMAGE_TAG || process.env.IMAGE_TAG}`;
const imageRevisions = JSON.parse(process.env.CI_IMAGE_REVISIONS || '{}');
const docker = (...args) =>
  execFileSync('docker', args, {
    cwd: directory,
    env,
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
let started = false;
let audioFixtures;
try {
  await mkdir(directory);
  await symlink(root, join(directory, 'gyaruinthemix'), 'dir');
  await copyFile(
    join(root, 'deploy/bouncer/docker-compose.yml'),
    env.COMPOSE_FILE,
  );
  execFileSync('git', ['apply', join(root, 'deploy/bouncer/community.patch')], {
    cwd: directory,
  });
  const render = (file, ...options) =>
    JSON.parse(
      docker(
        'compose',
        ...options,
        '--project-directory',
        directory,
        '-f',
        file,
        'config',
        '--format',
        'json',
      ),
    );
  console.log(
    `Compose version: ${docker('compose', 'version', '--short').trim()}`,
  );
  // A disposable serializer probe only, never a deployment file or startup
  // input. Compare explicit false/true through this runner's exact CLI.
  const probeFile = join(directory, 'compose-serialization-probe.json');
  await writeFile(
    probeFile,
    JSON.stringify({
      services: Object.fromEntries(
        [false, true].map((create) => [
          create ? 'enabled' : 'disabled',
          {
            image: 'gyaruinthemix-game-audio:serialization-probe',
            volumes: [
              {
                type: 'bind',
                source: join(temporary, 'serialization-probe'),
                target: '/private/media',
                read_only: true,
                bind: { create_host_path: create },
              },
            ],
          },
        ]),
      ),
    }),
  );
  const probe = render(probeFile);
  const expectedMediaBindOptions = gameAudioFalseBindOptions({
    disabled: probe.services.disabled.volumes[0].bind,
    enabled: probe.services.enabled.volumes[0].bind,
  });
  const original = render(join(root, 'tests/fixtures/bouncer.original.yml'));
  const merged = render(env.COMPOSE_FILE);
  const oldServices = ['proxy', 'letsencrypt-companion', 'znc', 'limnoria'];
  const appServices = [
    ...(apiMode ? ['gyaruinthemix-api'] : []),
    ...(audioEnabled ? [GAME_AUDIO_SERVICE] : []),
    'gyaruinthemix-web',
  ];
  assertGameAudioCompose({
    original,
    config: merged,
    audioEnabled,
    apiMode,
    checkoutRoot: join(directory, 'gyaruinthemix'),
    expectedMediaSource: join(directory, 'gyaruinthemix/assets/music'),
    expectedSecretFile: env.GAME_AUDIO_SIGNING_KEY_FILE,
    expectedImage: env.GYARUINTHEMIX_GAME_AUDIO_IMAGE,
    expectedMediaBindOptions,
  });
  assert.deepEqual(
    Object.keys(merged.services).sort(),
    [...oldServices, ...appServices].sort(),
  );
  for (const name of oldServices)
    assert.deepEqual(
      merged.services[name],
      original.services[name],
      `${name} must remain unchanged`,
    );
  for (const name of Object.keys(original.volumes))
    assert.deepEqual(merged.volumes[name], original.volumes[name]);
  for (const name of Object.keys(original.networks))
    assert.deepEqual(merged.networks[name], original.networks[name]);
  assert.equal(merged.name, original.name);
  assert.doesNotMatch(await readFile(env.COMPOSE_FILE, 'utf8'), /^name:/m);
  const web = merged.services['gyaruinthemix-web'];
  const api = merged.services['gyaruinthemix-api'];
  const communityService = 'gyaruinthemix-community';
  const community = render(env.COMPOSE_FILE, '--profile', 'community').services[
    communityService
  ];
  assert.equal(community.image, env.GYARUINTHEMIX_API_IMAGE);
  assert.deepEqual(community.command, ['node', 'api/community-server.mjs']);
  assert.deepEqual(Object.keys(community.networks), ['gyaruinthemix']);
  assert.ok(community.networks.gyaruinthemix.aliases.includes('community'));
  assert.equal(community.environment.SITE_URL, env.SITE_URL);
  assert.equal(community.environment.STATE_DIR, '/app/state');
  assert.equal(community.environment.COMMUNITY_MODERATORS, '');
  assert.ok(!community.secrets?.length && !community.ports?.length);
  assert.equal(community.read_only, true);
  assert.deepEqual(
    community.volumes.map(({ source, target }) => [source, target]),
    [['gyaruinthemix_community_state', '/app/state']],
  );
  assert.deepEqual(Object.keys(web.networks).sort(), [
    'gyaruinthemix',
    'proxy-tier',
  ]);
  if (apiMode) {
    assert.deepEqual(Object.keys(api.networks), ['gyaruinthemix']);
    assert.ok(api.networks.gyaruinthemix.aliases.includes('api'));
  }
  assert.equal(merged.networks['proxy-tier'].name, 'nginx-proxy');
  if (apiMode) {
    assert.equal(
      api.environment.SITE_URL,
      `https://${web.environment.VIRTUAL_HOST}`,
    );
  }
  assert.equal(web.environment.LETSENCRYPT_HOST, web.environment.VIRTUAL_HOST);
  // www is opt-in routing/TLS only; checkout remains bound to the apex origin.
  env.STORE_DOMAIN = 'gyaruinthemix.com';
  env.STORE_HOSTS = `${env.STORE_DOMAIN},www.gyaruinthemix.com`;
  const staged = render(env.COMPOSE_FILE);
  const stagedWeb = staged.services['gyaruinthemix-web'];
  assert.equal(stagedWeb.environment.VIRTUAL_HOST, env.STORE_HOSTS);
  assert.equal(stagedWeb.environment.LETSENCRYPT_HOST, env.STORE_HOSTS);
  if (apiMode)
    assert.equal(
      staged.services['gyaruinthemix-api'].environment.SITE_URL,
      'https://gyaruinthemix.com',
    );
  for (const name of oldServices)
    assert.deepEqual(staged.services[name], original.services[name]);
  env.STORE_DOMAIN = 'gyaruinthemix.example';
  env.STORE_HOSTS = '';

  assert.equal(web.environment.GAME_AUDIO_ENABLED, String(audioEnabled));
  if (audioEnabled) {
    const audio = merged.services[GAME_AUDIO_SERVICE];
    assert.equal(audio.environment.GAME_AUDIO_ENABLED, 'true');
    assert.equal(
      audio.environment.AUDIO_ORIGIN,
      'https://gyaruinthemix.example',
    );
    assert.deepEqual(audio.build.labels, {
      'org.opencontainers.image.source':
        'https://github.com/aliceinwire/gyaruinthemix',
      'org.opencontainers.image.revision':
        process.env.GYARUINTHEMIX_REVISION || 'local',
    });
  }
  assert.equal(web.environment.VIRTUAL_PORT, '8080');
  assert.equal(web.environment.HTTPS_METHOD, 'redirect');
  assert.ok(!web.depends_on);
  assert.equal(web.build.args.CHECKOUT_MODE, apiMode ? 'api' : 'payment_links');
  if (apiMode) {
    assert.deepEqual(api.profiles, ['checkout-api']);
    assert.ok(!api.depends_on);
  } else assert.equal(api, undefined);
  for (const service of apiMode ? [web, api] : [web]) {
    assert.equal(service.ports?.length || 0, 0);
    assert.equal(service.build.context, join(directory, 'gyaruinthemix'));
    assert.equal(service.read_only, true);
    assert.deepEqual(service.cap_drop, ['ALL']);
    if (service === web) {
      assert.ok(
        service.volumes.some(
          (volume) =>
            volume.type === 'volume' &&
            volume.source === 'gyaruinthemix_podcast_cache' &&
            volume.target === '/var/lib/podcast',
        ),
      );
    } else
      assert.ok(!service.volumes?.some((volume) => volume.type === 'bind'));
  }
  if (apiMode) {
    assert.deepEqual(
      api.volumes.map((volume) => volume.source),
      ['gyaruinthemix_webhook_state'],
    );
    assert.ok(!web.secrets?.length);
    for (const name of ['stripe_secret_key', 'stripe_webhook_secret']) {
      const secret = merged.secrets[`gyaruinthemix_${name}`];
      assert.equal(secret.file, join(directory, 'gyaruinthemix/secrets', name));
      assert.ok(
        api.secrets.some(
          (item) =>
            item.source === `gyaruinthemix_${name}` && item.target === name,
        ),
      );
    }
  }
  assert.ok(!web.secrets?.length);
  console.log(
    'PASS merged Compose: four original services/networks/volumes preserved, website paths, secret targets, API alias and isolation',
  );
  if (!configOnly) {
    // Only the runner gets a private test port and uniquely named proxy network.
    // No proxy, companion, ZNC or Limnoria image is built or started in this test.
    const override = join(directory, 'ci.yaml');
    await writeFile(
      override,
      `services:\n  gyaruinthemix-web:\n    ports: ["127.0.0.1:8089:8080"]\nnetworks:\n  proxy-tier:\n    name: ${project}-proxy\n`,
    );
    env.COMPOSE_FILE += `:${override}`;
    if (!noBuild && process.env.CI_DOCKER_CACHE === 'true') {
      for (const service of buildAudioOnly
        ? [GAME_AUDIO_SERVICE]
        : appServices) {
        const name =
          service === 'gyaruinthemix-web'
            ? apiMode
              ? 'web-api'
              : 'web'
            : service.replace('gyaruinthemix-', '');
        buildImage(
          name,
          merged.services[service].image,
          process.env.GYARUINTHEMIX_REVISION,
        );
      }
    } else if (!noBuild)
      docker(
        'compose',
        'build',
        '--pull',
        ...(buildAudioOnly ? [GAME_AUDIO_SERVICE] : appServices),
      );
    if (audioEnabled) {
      if (!noBuild && process.env.CI_DOCKER_CACHE === 'true') {
        buildImage(
          'game-audio-packager',
          packagerImage,
          process.env.GYARUINTHEMIX_REVISION,
        );
      } else if (!noBuild)
        docker(
          'build',
          '--pull',
          '--target',
          'packager',
          '--build-arg',
          `GYARUINTHEMIX_REVISION=${process.env.GYARUINTHEMIX_REVISION || 'local'}`,
          '-t',
          packagerImage,
          '-f',
          join(root, 'Dockerfile.game-audio'),
          root,
        );
      audioFixtures = await prepareGameAudioFixturesInContainer({
        root: resolve(root),
        temporary,
        secretFile: env.GAME_AUDIO_SIGNING_KEY_FILE,
        packagerImage,
        servingImage: env.GYARUINTHEMIX_GAME_AUDIO_IMAGE,
        docker,
      });
    }
    // Reused release images are never rebuilt between their smoke test and push.
    for (const service of appServices) {
      const [image] = JSON.parse(
        docker('image', 'inspect', merged.services[service].image),
      );
      assert.equal(
        image.Config.Labels['org.opencontainers.image.source'],
        'https://github.com/aliceinwire/gyaruinthemix',
      );
      assert.equal(
        image.Config.Labels['org.opencontainers.image.revision'],
        imageRevisions[
          service === 'gyaruinthemix-web'
            ? apiMode
              ? 'web-api'
              : 'web'
            : service.replace('gyaruinthemix-', '')
        ] ||
          process.env.GYARUINTHEMIX_REVISION ||
          'local',
      );
    }
    // Use the existing API build. Release checks also supply it to the
    // Payment Links job, where no Stripe credentials are available.
    if (!audioEnabled && (apiMode || process.env.CI_API_IMAGE)) {
      env.COMPOSE_PROFILES = [env.COMPOSE_PROFILES, 'community']
        .filter(Boolean)
        .join(',');
      env.COMMUNITY_ENABLED = 'true';
      appServices.push(communityService);
      appServices.sort();
    }
    started = true;
    docker(
      'compose',
      'up',
      '--no-build',
      '--no-deps',
      '--pull',
      'never',
      '--wait',
      '--wait-timeout',
      '120',
      ...appServices,
    );
    docker('compose', 'exec', '-T', 'gyaruinthemix-web', 'nginx', '-t');
    const running = docker('compose', 'ps', '--services', '--status', 'running')
      .trim()
      .split('\n')
      .sort();
    assert.deepEqual(running, appServices);
    const smoke = () =>
      process.stdout.write(
        execFileSync(
          process.execPath,
          [
            join(
              root,
              apiMode ? 'scripts/ci-smoke.mjs' : 'scripts/ci-secretless.mjs',
            ),
          ],
          {
            cwd: directory,
            env,
            encoding: 'utf8',
            maxBuffer: 4 * 1024 * 1024,
          },
        ),
      );
    const routeSmoke = (enabled = audioEnabled) => {
      // The parent intentionally uses synchronous Docker commands. HTTP checks
      // therefore own a fresh process/pool for every phase, rather than reusing
      // sockets whose close events could be pending across a container restart.
      process.stdout.write(
        execFileSync(
          process.execPath,
          [join(root, 'scripts/ci-bouncer-http.mjs')],
          {
            cwd: directory,
            env: { ...env, GAME_AUDIO_ENABLED: String(enabled) },
            encoding: 'utf8',
            maxBuffer: 4 * 1024 * 1024,
          },
        ),
      );
    };
    const audioIsolation = () => {
      if (!audioEnabled) return;
      const [container] = JSON.parse(
        docker(
          'inspect',
          docker('compose', 'ps', '-q', GAME_AUDIO_SERVICE).trim(),
        ),
      );
      assert.equal(container.State.Health.Status, 'healthy');
      assert.equal(container.State.OOMKilled, false);
      assert.equal(container.Config.User, '10001:10001');
      assert.equal(container.HostConfig.ReadonlyRootfs, true);
      assert.equal(container.HostConfig.Privileged, false);
      assert.deepEqual(container.HostConfig.CapDrop, ['ALL']);
      assert.ok(
        container.HostConfig.SecurityOpt.includes('no-new-privileges:true'),
      );
      assert.ok(
        container.HostConfig.Memory >= 32 * 1024 * 1024 &&
          container.HostConfig.Memory <= 192 * 1024 * 1024,
      );
      assert.ok(
        container.HostConfig.NanoCpus > 0 &&
          container.HostConfig.NanoCpus <= 750000000,
      );
      assert.ok(
        container.HostConfig.PidsLimit > 0 &&
          container.HostConfig.PidsLimit <= 64,
      );
      assert.deepEqual(container.HostConfig.PortBindings || {}, {});
      assert.equal(Object.keys(container.NetworkSettings.Networks).length, 1);
      assert.deepEqual(
        container.Mounts.map((mount) => mount.Destination).sort(),
        ['/private/media', '/run/secrets/game_audio_signing_key'],
      );
      assert.ok(container.Mounts.every((mount) => mount.RW === false));
    };
    smoke();
    routeSmoke();
    audioIsolation();
    docker('compose', 'restart', ...appServices);
    docker(
      'compose',
      'up',
      '--no-build',
      '--no-deps',
      '--pull',
      'never',
      '--wait',
      '--wait-timeout',
      '120',
      ...appServices,
    );
    smoke();
    routeSmoke();
    audioIsolation();
    if (audioEnabled) {
      docker('compose', 'stop', GAME_AUDIO_SERVICE);
      routeSmoke(false);
      docker(
        'compose',
        'up',
        '--no-build',
        '--no-deps',
        '--pull',
        'never',
        '--wait',
        '--wait-timeout',
        '120',
        GAME_AUDIO_SERVICE,
      );
      routeSmoke();
      audioIsolation();
    }
    console.log(
      'PASS merged website startup and restart; existing services were never started',
    );
  }
} catch (error) {
  if (started) {
    try {
      process.stdout.write(
        docker(
          'compose',
          'logs',
          '--no-color',
          '--tail',
          '50',
          'gyaruinthemix-web',
        ),
      );
    } catch {
      /* Preserve the original failure. */
    }
  }
  throw error;
} finally {
  try {
    if (started)
      docker(
        'compose',
        'down',
        '--volumes',
        '--remove-orphans',
        '--timeout',
        '20',
      );
  } finally {
    try {
      if (audioFixtures) await audioFixtures.cleanup();
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  }
}
