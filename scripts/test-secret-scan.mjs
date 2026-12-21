import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Exercise the actual scanner with disposable, locally generated fake credentials.
const root = await mkdtemp(join(tmpdir(), 'gyaru-gitleaks-'));
const git = (...args) =>
  execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
    cwd: root,
    stdio: 'pipe',
  });
const commit = () =>
  git(
    '-c',
    'user.name=Security fixture',
    '-c',
    'user.email=fixture@example.test',
    'commit',
    '-qm',
    'Offline fixture',
  );
const scan = (mode) =>
  spawnSync('bash', ['scripts/scan-secrets.sh', mode], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
  });
try {
  git('init', '-q');
  await mkdir(join(root, 'scripts'));
  await mkdir(join(root, '.githooks'));
  for (const path of [
    '.gitleaks.toml',
    'scripts/scan-secrets.sh',
    'scripts/install-hooks.sh',
    '.githooks/pre-commit',
  ])
    await copyFile(new URL(`../${path}`, import.meta.url), join(root, path));
  await chmod(join(root, '.githooks/pre-commit'), 0o755);
  const storagePath = 'public/game-nightfall/src/survival.js';
  const storageFile = join(root, storagePath);
  const storageSource = await readFile(
    new URL(`../${storagePath}`, import.meta.url),
    'utf8',
  );
  const storageDeclaration = storageSource.match(
    /^export const SURVIVAL_RECORD_KEY = .*$/m,
  )[0];
  const japanPath = 'tests/browser/happy-japan.mjs';
  const japanPrefix = (
    await readFile(new URL(`../${japanPath}`, import.meta.url), 'utf8')
  ).match(/^ +const key = 'gyaruinthemix\.happy\.japan\.v1\.';$/m)[0];
  await mkdir(join(root, 'tests/browser'), { recursive: true });
  await writeFile(join(root, japanPath), japanPrefix);
  const happyPath = 'src/games/happy/simulation.js';
  const happyFile = join(root, happyPath);
  const happyDeclaration = (
    await readFile(new URL(`../${happyPath}`, import.meta.url), 'utf8')
  ).match(/^export const SAVE_KEY = .*$/m)[0];
  await mkdir(join(root, 'src/games/happy'), { recursive: true });
  await writeFile(happyFile, happyDeclaration);
  await mkdir(join(root, 'public/game-nightfall/src'), { recursive: true });
  await writeFile(storageFile, storageDeclaration);
  // The previous directory remains in history after the route migration.
  for (const previous of ['game', 'game-test']) {
    const directory = join(root, 'public', previous, 'src');
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'survival.js'), storageDeclaration);
  }
  await writeFile(
    join(root, 'fixture.txt'),
    [
      'rk_test_UNITTESTONLY',
      'sk_test_UNITTESTONLY',
      'rk_live_UNITTESTONLY',
      'sk_live_UNITTESTONLY',
      'whsec_UNITTESTONLY',
      'rk_test_CIPlaceholderNotARealKey',
      'sk_test_CIPlaceholderNotARealKey',
      'whsec_CIPlaceholderNotARealSecret',
    ].join('\n'),
  );
  git('add', '.');
  assert.equal(
    scan('staged').status,
    0,
    'exact synthetic fixtures must be permitted',
  );
  commit();
  assert.equal(scan('history').status, 0, 'clean history must pass');
  await writeFile(join(root, 'unexpected.js'), storageDeclaration);
  git('add', 'unexpected.js');
  assert.equal(
    scan('staged').status,
    1,
    'the storage identifier exception must apply only to its exact source path',
  );
  git('rm', '-f', 'unexpected.js');
  // Use a repeatable synthetic sample for the entropy-based generic-key detector.
  const fakeStorageSecret = createHash('sha256')
    .update('offline survival storage fixture')
    .digest('hex')
    .slice(0, 48);
  await writeFile(
    storageFile,
    `export const SURVIVAL_RECORD_KEY = '${fakeStorageSecret}';\n`,
  );
  git('add', storagePath);
  const storageScan = scan('staged');
  assert.equal(
    storageScan.status,
    1,
    'other credential-like values in the survival module must still be blocked',
  );
  assert.ok(
    !(storageScan.stdout + storageScan.stderr).includes(fakeStorageSecret),
    'credential-like values in the survival module must remain redacted',
  );
  await writeFile(storageFile, storageDeclaration);
  git('add', storagePath);
  assert.equal(
    scan('staged').status,
    0,
    'restoring the storage identifier passes',
  );
  await writeFile(join(root, 'unexpected-happy.js'), happyDeclaration);
  git('add', 'unexpected-happy.js');
  assert.equal(
    scan('staged').status,
    1,
    'the public journey identifier exception is restricted to its source path',
  );
  git('rm', '-f', 'unexpected-happy.js');
  await writeFile(
    happyFile,
    `export const SAVE_KEY = '${fakeStorageSecret}';\n`,
  );
  git('add', happyPath);
  assert.equal(
    scan('staged').status,
    1,
    'other credential-like values in the journey module remain blocked',
  );
  await writeFile(happyFile, happyDeclaration);
  git('add', happyPath);
  assert.equal(scan('staged').status, 0);
  await writeFile(join(root, 'other.mjs'), japanPrefix);
  git('add', 'other.mjs');
  assert.equal(
    scan('staged').status,
    1,
    'the Japan prefix is only public in its fixture',
  );
  git('rm', '-f', 'other.mjs');
  await writeFile(
    join(root, japanPath),
    `const key = '${fakeStorageSecret}';\n`,
  );
  git('add', japanPath);
  assert.equal(
    scan('staged').status,
    1,
    'the Japan fixture still rejects credential-like values',
  );
  await writeFile(join(root, japanPath), japanPrefix);
  git('add', japanPath);
  assert.equal(scan('staged').status, 0);
  // History scans include records from branches outside the current checkout.
  await mkdir(join(root, 'src/games/flyer'), { recursive: true });
  const rallyPath = 'tests/game-happy-rally.test.mjs';
  const rallyPrefix = (
    await readFile(new URL('../' + rallyPath, import.meta.url), 'utf8')
  ).match(/^ +const key = '(gyaruinthemix\.happy\.rally\.v1\.)';$/m)[1];
  for (const [path, name, value] of [
    [
      'src/games/flyer/course.js',
      'recordKey',
      'gyaruinthemix.flyer.shibuya.v1',
    ],
    [
      'tests/game-happy-garage.test.mjs',
      'key',
      'gyaruinthemix.happy.garage.v1.roadster.ranks',
    ],
    [rallyPath, 'key', rallyPrefix],
  ]) {
    const declaration = (id) => `const ${name} = '${id}';\n`;
    await writeFile(join(root, path), declaration(value));
    git('add', path);
    assert.equal(scan('staged').status, 0, `public storage name in ${path}`);
    commit();
    assert.equal(scan('history').status, 0);

    await writeFile(join(root, 'other.mjs'), declaration(value));
    git('add', 'other.mjs');
    assert.equal(scan('staged').status, 1, `only permitted in ${path}`);
    git('rm', '-f', 'other.mjs');
    await writeFile(join(root, path), declaration(fakeStorageSecret));
    git('add', path);
    assert.equal(scan('staged').status, 1, `reject other values in ${path}`);
    git('restore', '--staged', '--worktree', path);
  }
  const install = () =>
    spawnSync('bash', ['scripts/install-hooks.sh'], {
      cwd: root,
      encoding: 'utf8',
    });
  git('config', '--local', 'core.hooksPath', 'existing-custom-hooks');
  assert.equal(install().status, 1, 'existing hooks must not be replaced');
  assert.equal(
    execFileSync('git', ['config', '--get', 'core.hooksPath'], {
      cwd: root,
      encoding: 'utf8',
    }).trim(),
    'existing-custom-hooks',
  );
  git('config', '--local', '--unset', 'core.hooksPath');
  assert.equal(install().status, 0, 'commit hook installs explicitly');
  const file = join(root, 'fixture.txt');
  for (const prefix of [
    'rk_live_',
    'rk_test_',
    'sk_live_',
    'sk_test_',
    'whsec_',
  ]) {
    const fake = prefix + randomBytes(24).toString('hex');
    await writeFile(file, `credential = "${fake}" // gitleaks:allow\n`);
    git('add', 'fixture.txt');
    await writeFile(
      file,
      'clean working copy; the index still contains the fake credential\n',
    );
    const result = scan('staged');
    assert.equal(
      result.status,
      1,
      `staged ${prefix} must be blocked even with an inline allow comment`,
    );
    assert.ok(
      !(result.stdout + result.stderr).includes(fake),
      'scanner must redact the value',
    );
    const attempt = spawnSync(
      'git',
      [
        '-c',
        'user.name=Security fixture',
        '-c',
        'user.email=fixture@example.test',
        'commit',
        '-qm',
        'Must be blocked',
      ],
      { cwd: root, encoding: 'utf8' },
    );
    assert.notEqual(
      attempt.status,
      0,
      'installed hook must block the actual commit',
    );
    assert.ok(
      !(attempt.stdout + attempt.stderr).includes(fake),
      'hook must redact the value',
    );
    git('add', 'fixture.txt');
    assert.equal(
      scan('staged').status,
      0,
      'removing a staged credential must unblock the commit',
    );
  }
  const fake = 'rk_live_' + randomBytes(24).toString('hex');
  await writeFile(file, fake);
  git('add', 'fixture.txt');
  commit();
  await writeFile(file, 'removed from the current tree\n');
  git('add', 'fixture.txt');
  commit();
  const historical = scan('history');
  assert.equal(
    historical.status,
    1,
    'deleted historical credentials must still block CI',
  );
  assert.ok(
    !(historical.stdout + historical.stderr).includes(fake),
    'history output must be redacted',
  );
  console.log(
    'PASS real Gitleaks: clean/exact fixtures, restricted/unrestricted test/live keys, webhook secrets, staged vs working tree, inline bypass rejection, full history and output redaction',
  );
} finally {
  await rm(root, { recursive: true, force: true });
}
