"""Offline guided-setup tests: mocked Docker/tools and disposable synthetic fixtures only."""
import contextlib
import copy
import importlib.util
import hashlib
import io
import json
import os
from pathlib import Path
import stat
import subprocess
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("audio_setup", ROOT / "deploy/bouncer/setup-audio.py")
setup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(setup)
CANONICAL = (ROOT / "deploy/bouncer/docker-compose.yml").read_text()


def legacy_compose():
    text = CANONICAL
    for section, name in (("services", setup.AUDIO), ("secrets", setup.update.AUDIO_SECRET)):
        start, end = setup.entry(text, section, name)
        text = text[:start] + text[end:]
    return "\n".join(line for line in text.splitlines() if "GAME_AUDIO_ENABLED:" not in line and "Resolved by the installed updater" not in line) + "\n"


MEMBERSHIP_KEYS = (
    "MEMBER_AUTH_ENABLED", "MEMBERSHIP_ENABLED", "MEMBERSHIP_DETAILS_REVIEWED",
    "STRIPE_PRICE_MEMBERSHIP", "MEMBERSHIP_AMOUNT_JPY", "MEMBERSHIP_PORTAL_URL",
    "MEMBER_EMAIL_FROM", "MEMBER_EMAIL_API_KEY_FILE", "MEMBER_CONTENT_DIR",
)


def pre_membership_compose(text):
    return "".join(line for line in text.splitlines(keepends=True)
                   if not any(line.startswith("      " + key + ":") for key in MEMBERSHIP_KEYS))


class FakeSetup(setup.AudioSetup):
    def __init__(self, directory, key_file=None, mode="payment_links", legacy=True):
        super().__init__(directory, key_file)
        self.mode = mode
        self.calls = []
        self.activations = []
        self.packaged = 0
        self.packaged_images = []
        self.fail_package = False
        self.fail_packager_pull = False
        self.fail_activate = False
        self.fail_rollback = False
        self.concurrent = False
        self.revision = "a" * 40
        self.image_revision = self.revision
        self.image_source = setup.update.SOURCE
        self.image_mode = mode
        self.packager_image = "sha256:" + "d" * 64
        self.packager_revision = self.revision
        self.packager_source = setup.update.SOURCE
        self.packager_role = "audio-packager"
        self.architecture = "amd64"
        self.security_options = []
        self.docker_limits = dict.fromkeys(
            ("MemoryLimit", "SwapLimit", "CpuCfsQuota", "CpuCfsPeriod", "PidsLimit"), True)
        self.remote = False
        self.containers = {}
        self.ids = {setup.WEB: "1" * 64, setup.API: "2" * 64, setup.AUDIO: "3" * 64, "proxy": "4" * 64}
        self.desired = {setup.WEB: "sha256:" + "a" * 64, setup.AUDIO: "sha256:" + "b" * 64}
        if mode == "api":
            self.desired[setup.API] = "sha256:" + "c" * 64
        self.checkout.mkdir()
        (self.checkout / "deploy/bouncer").mkdir(parents=True)
        (self.checkout / "deploy/bouncer/docker-compose.yml").write_text(CANONICAL)
        self.hls.mkdir(parents=True)
        (self.directory / "docker-compose.yml").write_text(legacy_compose() if legacy else CANONICAL)
        (self.directory / ".env").write_text("# operator note\nCOMPOSE_PROJECT_NAME=existing-bouncer\nSTORE_DOMAIN=example.invalid\nCHECKOUT_MODE=" + mode + "\nCOMPOSE_PROFILES=" + ("checkout-api,operator-extra" if mode == "api" else "operator-extra") + "\nUNRELATED='keep # this' # unchanged\n")
        self.fixture_key = Path.home() / ".gyaruinthemix-secrets/game_audio_signing_key"
        self.fixture_key.parent.mkdir(mode=0o700, exist_ok=True)
        self.fixture_key.write_bytes(b"synthetic fixture, not a real key" * 2)
        self.fixture_key.chmod(0o600)
        self.add_container(setup.WEB, "sha256:" + "1" * 64)
        self.add_container("proxy", "sha256:" + "4" * 64)
        if mode == "api":
            self.add_container(setup.API, "sha256:" + "2" * 64)

    def add_container(self, name, image, labels=None):
        self.containers[name] = {"Id": self.ids[name], "Image": image,
                                 "Config": {"Labels": {"com.docker.compose.project": "existing-bouncer", "com.docker.compose.service": name, **(labels or {})}},
                                 "RestartCount": 0, "State": {"Running": True, "Restarting": False, "StartedAt": "2026-10-20T00:00:00Z", "Health": {"Status": "healthy"}}}

    def dependencies(self):
        pass

    def reviewed_checkout(self):
        return self.revision

    def permissions(self, key):
        return []

    def config_document(self, document, changes):
        text = (self.directory / ".env").read_bytes().decode()
        values = {key: setup.dotenv_value(text, key) for key in setup.MANAGED_ENV}
        values.update(changes)
        enabled = values["GAME_AUDIO_ENABLED"] or "false"
        config = {"name": "existing-bouncer", "services": {
            "proxy": {"build": {"context": str(self.directory / "proxy")}},
            setup.WEB: {"image": setup.update.REGISTRY + ("web-api" if self.mode == "api" else "web") + ":main", "build": {"args": {"CHECKOUT_MODE": self.mode}}, "environment": {}},
            setup.API: {"image": setup.update.REGISTRY + "api:main", "profiles": ["checkout-api"]},
        }, "secrets": {"other": {"file": str(self.directory / "other")}}}
        if "GAME_AUDIO_ENABLED:" in document:
            config["services"][setup.WEB]["environment"]["GAME_AUDIO_ENABLED"] = enabled
        if setup.AUDIO + ":" in document:
            config["services"][setup.AUDIO] = {"image": setup.update.REGISTRY + "game-audio:main", "profiles": ["game-audio"],
                "environment": {"GAME_AUDIO_ENABLED": enabled, "AUDIO_MEDIA_ROOT": "/private/media/.hls", "AUDIO_SIGNING_KEY_FILE": "/run/secrets/game_audio_signing_key"},
                "volumes": [{"type": "bind", "source": str(self.library), "target": "/private/media", "read_only": True, "bind": {"create_host_path": False}}],
                "secrets": [{"source": setup.update.AUDIO_SECRET, "target": "game_audio_signing_key"}]}
            config["secrets"][setup.update.AUDIO_SECRET] = {"file": values["GAME_AUDIO_SIGNING_KEY_FILE"] or str(self.fixture_key)}
        return config

    def compose(self, *args, images=None, labels=None):
        self.calls.append(("compose", args, images, labels))
        if args[0] == "config":
            return json.dumps(self.config_document((self.directory / "docker-compose.yml").read_text(), {}))
        if args[0] == "up":
            self.activations.append((args, images.copy(), labels))
            for name, image in images.items():
                self.ids[name] = ("e" if image == self.desired.get(name) else "f") + self.ids[name][1:]
                self.add_container(name, image, labels)
            if self.fail_activate and images == self.desired:
                raise setup.Error("synthetic health failure")
            if self.fail_rollback and images != self.desired:
                raise setup.Error("synthetic rollback failure")
            return ""
        raise AssertionError(args)

    def docker(self, *args):
        self.calls.append(("docker", args))
        if args == ("context", "inspect"):
            return json.dumps([{"Endpoints": {"docker": {"Host": "ssh://remote" if self.remote else "unix:///var/run/docker.sock"}}}])
        if args[:2] == ("info", "--format"):
            if args[2] == "{{json .}}":
                return json.dumps({"Architecture": self.architecture,
                                   "SecurityOptions": self.security_options,
                                   **self.docker_limits})
            return json.dumps(self.security_options) if "SecurityOptions" in args[2] else self.architecture
        if args[0] == "ps":
            name = args[-1].split("=", 2)[-1]
            return self.containers.get(name, {}).get("Id", "")
        if args[0] == "inspect":
            return json.dumps([next(value for value in self.containers.values() if value["Id"] == args[1])])
        if args[0] == "pull":
            if "game-audio-packager:" in args[1] and self.fail_packager_pull:
                raise setup.Error("synthetic missing packager image")
            return ""
        if args[:2] == ("image", "inspect"):
            if "game-audio-packager:" in args[2]:
                return json.dumps([{"Id": self.packager_image, "Config": {"Labels": {
                    "org.opencontainers.image.source": self.packager_source,
                    "org.opencontainers.image.revision": self.packager_revision,
                    "io.gyaruinthemix.role": self.packager_role,
                }}}])
            name = setup.AUDIO if "game-audio:" in args[2] else setup.API if args[2].startswith(setup.update.REGISTRY + "api:") else setup.WEB
            return json.dumps([{"Id": self.desired[name], "Config": {"Labels": {"org.opencontainers.image.source": self.image_source, "org.opencontainers.image.revision": self.image_revision, "io.gyaruinthemix.checkout-mode": self.image_mode}}}])
        if args[0] == "stop":
            return ""
        if args[0] == "rm":
            name = next(name for name, value in self.containers.items() if value["Id"] == args[1])
            del self.containers[name]
            return ""
        raise AssertionError(args)

    def package_audio(self, image_id):
        self.packaged += 1
        self.packaged_images.append(image_id)
        if self.fail_package:
            raise setup.Error("synthetic packaging failure")
        (self.hls / "catalog.json").write_text('{"synthetic":"catalog"}\n')
        if self.concurrent:
            self.containers[setup.WEB]["Image"] = "sha256:" + "9" * 64


class SetupTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.home = Path(self.temporary.name) / "home"
        self.home.mkdir(mode=0o700)
        self.directory = self.home / "bouncer"
        self.directory.mkdir(mode=0o700)
        self.home_patch = patch.object(Path, "home", return_value=self.home)
        self.home_patch.start()
        self.addCleanup(self.home_patch.stop)
        # The hosted test sandbox has ambient .git sentinel directories. Model real
        # Git ancestry only inside this disposable fixture, not the sandbox wrapper.
        self.git_patch = patch.object(setup, "inside_git", side_effect=lambda path: any((ancestor / ".git").exists() for ancestor in (Path(path), *Path(path).parents) if ancestor == self.home or self.home in ancestor.parents))
        self.git_patch.start()
        self.addCleanup(self.git_patch.stop)
        self.output = io.StringIO()
        self.redirect = contextlib.redirect_stdout(self.output)
        self.redirect.__enter__()
        self.addCleanup(self.redirect.__exit__, None, None, None)

    def fixture(self, **kwargs):
        return FakeSetup(self.directory, **kwargs)

    def tree(self):
        return {str(path.relative_to(self.home)): (path.stat().st_mode, path.read_bytes() if path.is_file() else None)
                for path in self.home.rglob("*")}

    def test_default_plan_has_no_writes_pulls_key_generation_or_container_actions(self):
        fixture = self.fixture()
        before = self.tree()
        with patch.object(setup.os, "urandom", side_effect=AssertionError("random called")), patch.object(setup, "AudioSetup", return_value=fixture):
            self.assertEqual(setup.main(["--directory", str(self.directory)]), 0)
        self.assertEqual(self.tree(), before)
        self.assertFalse((self.directory / setup.LOCK).exists())
        self.assertFalse(any(call[0] == "docker" and call[1][0] == "pull" for call in fixture.calls))

    def test_old_api_plan_preserves_membership_absence_and_dotenv_values(self):
        fixture = self.fixture(mode="api")
        compose = self.directory / "docker-compose.yml"
        compose.write_text(pre_membership_compose(compose.read_text()))
        env = self.directory / ".env"
        env.write_text(env.read_text() + "MEMBER_AUTH_ENABLED=true\nMEMBERSHIP_ENABLED=true\nMEMBERSHIP_DETAILS_REVIEWED=true\n")
        before = self.tree()
        with patch.object(setup.os, "urandom", side_effect=AssertionError("random called")):
            plan = fixture.plan()
        self.assertEqual(self.tree(), before)
        for key in MEMBERSHIP_KEYS:
            self.assertNotIn("      " + key + ":", plan["compose_after"])
        for key in ("MEMBER_AUTH_ENABLED", "MEMBERSHIP_ENABLED", "MEMBERSHIP_DETAILS_REVIEWED"):
            self.assertEqual(setup.dotenv_value(plan["env_after"], key), "true")
            self.assertNotIn(key, plan["changes"])
        self.assertEqual(set(plan["changes"]), set(setup.MANAGED_ENV))
        self.assertFalse(any(call[0] == "docker" and call[1][0] == "pull" for call in fixture.calls))

    def test_audio_setup_preserves_the_optional_community_service(self):
        with tempfile.TemporaryDirectory() as folder:
            compose = Path(folder) / "docker-compose.yml"
            compose.write_text(CANONICAL)
            subprocess.run(["git", "apply", str(ROOT / "deploy/bouncer/community.patch")],
                           check=True, cwd=folder)
            installed = compose.read_text()
            self.assertIn("COMMUNITY_ENABLED:", installed)
            self.assertIn(setup.update.COMMUNITY, installed)
            self.assertEqual(setup.merge_compose(installed, CANONICAL), installed)

    def test_plan_distinguishes_deployment_root_private_music_and_one_shot_helper(self):
        fixture = self.fixture()
        fixture.show_plan(fixture.plan())
        text = self.output.getvalue()
        self.assertIn(f"Deployment root (--directory): {self.directory}", text)
        self.assertIn(f"Private music input: {fixture.library}", text)
        self.assertIn(f"generated output: {fixture.hls}", text)
        self.assertIn("not the nested music directory", text)
        self.assertIn("one-shot packager", text)
        self.assertIn("no host Node, FFmpeg or package installation", text)

    def test_help_preserves_directory_option_and_default_but_explains_its_scope(self):
        with self.assertRaises(SystemExit) as exited:
            setup.main(["--help"])
        self.assertEqual(exited.exception.code, 0)
        text = " ".join(self.output.getvalue().split())
        self.assertIn("--directory DEPLOYMENT_ROOT", text)
        self.assertIn("default: ~/bouncer", text)
        self.assertIn("DEPLOYMENT_ROOT/gyaruinthemix/assets/music", text)

    def test_host_dependencies_are_python_git_and_docker_only(self):
        fixture = self.fixture()
        def executable(name, *, path):
            self.assertEqual(path, setup.TOOL_PATH)
            return "/usr/bin/" + name if name in ("git", "docker") else None
        with patch.object(setup.sys, "version_info", (3, 9)), patch.object(setup.sys, "platform", "linux"), \
                patch.object(setup.shutil, "which", side_effect=executable) as which, \
                patch.object(fixture, "command") as command, patch.object(fixture, "validate_packaging_docker") as local:
            setup.AudioSetup.dependencies(fixture)
        self.assertEqual([call.args[0] for call in which.call_args_list], ["git", "docker"])
        command.assert_called_once_with(["docker", "compose", "version"])
        local.assert_called_once_with()

    def test_host_dependencies_fail_closed_without_installing_missing_git_or_docker(self):
        fixture = self.fixture()
        for missing in ("git", "docker"):
            with self.subTest(missing=missing), \
                    patch.object(setup.shutil, "which", side_effect=lambda name, **_: None if name == missing else "/usr/bin/" + name), \
                    patch.object(fixture, "command") as command, \
                    patch.object(fixture, "validate_packaging_docker") as local, \
                    self.assertRaisesRegex(setup.Error, f"Existing {missing} is required"):
                setup.AudioSetup.dependencies(fixture)
            command.assert_not_called()
            local.assert_not_called()

    def test_root_preflight_rejects_before_tools_private_key_or_config_mutations(self):
        fixture = self.fixture()
        before = self.tree()
        with patch.object(setup.os, "geteuid", return_value=0), \
                patch.object(setup.shutil, "which") as which, \
                patch.object(fixture, "command") as command, \
                self.assertRaises(setup.Error):
            setup.AudioSetup.dependencies(fixture)
        which.assert_not_called()
        command.assert_not_called()
        self.assertEqual(self.tree(), before)

    def test_plan_rejects_unsupported_docker_resource_caps_before_private_mutation(self):
        fixture = self.fixture()
        before = self.tree()
        for name in fixture.docker_limits:
            for value in (False, None, "true", 1):
                with self.subTest(capability=name, value=value), \
                        patch.dict(fixture.docker_limits, {name: value}), \
                        patch.object(setup.shutil, "which", side_effect=lambda tool, **_: "/usr/bin/" + tool), \
                        patch.object(fixture, "dependencies", side_effect=lambda: setup.AudioSetup.dependencies(fixture)), \
                        patch.object(fixture, "command") as command, \
                        self.assertRaises(setup.Error):
                    fixture.plan()
                command.assert_not_called()
                self.assertEqual(self.tree(), before)
        self.assertEqual(fixture.packaged, 0)
        self.assertFalse(any(call[0] == "docker" and call[1][0] == "pull" for call in fixture.calls))

    def test_payment_links_activation_uses_same_release_and_scoped_ids(self):
        fixture = self.fixture()
        before_proxy = copy.deepcopy(fixture.containers["proxy"])
        key_before = fixture.fixture_key.read_bytes()
        plan = fixture.plan()
        fixture.apply(plan)
        self.assertEqual(len(fixture.activations), 1)
        args, images, labels = fixture.activations[0]
        self.assertEqual(set(images), {setup.WEB, setup.AUDIO})
        self.assertEqual(images, fixture.desired)
        self.assertIn("--no-deps", args)
        self.assertIn("--no-build", args)
        self.assertIn("--wait", args)
        self.assertEqual(args[args.index("--pull") + 1], "never")
        self.assertRegex(labels[setup.TRANSACTION_LABEL], r"^[0-9a-f]{32}$")
        self.assertEqual(fixture.containers["proxy"], before_proxy)
        self.assertEqual(fixture.fixture_key.read_bytes(), key_before)
        pulls = [call[1][1] for call in fixture.calls if call[0] == "docker" and call[1][0] == "pull"]
        self.assertTrue(all(image.endswith(":sha-" + "a" * 40) for image in pulls))
        self.assertIn(setup.update.REGISTRY + "game-audio-packager:sha-" + fixture.revision, pulls)
        self.assertEqual(fixture.packaged_images, [fixture.packager_image])
        self.assertEqual(fixture.read_journal()["phase"], "complete")
        self.assertNotIn(fixture.packager_image, fixture.journal_path.read_text())
        self.assertNotIn(fixture.packager_image, fixture.state_path.read_text())
        self.assertIn("UNRELATED='keep # this' # unchanged", (self.directory / ".env").read_text())

    def test_api_mode_and_extra_profiles_preserved(self):
        fixture = self.fixture(mode="api")
        plan = fixture.plan()
        self.assertIn("COMPOSE_PROFILES=checkout-api,operator-extra,game-audio", plan["env_after"])
        fixture.apply(plan)
        self.assertEqual(set(fixture.activations[0][1]), {setup.WEB, setup.API, setup.AUDIO})

    def test_declined_and_noninteractive_apply_do_not_create_lock(self):
        fixture = self.fixture()
        for tty, answer in ((False, "ENABLE AUDIO " + "a" * 12), (True, "no")):
            with self.subTest(tty=tty), patch.object(setup, "AudioSetup", return_value=fixture), patch.object(setup.sys.stdin, "isatty", return_value=tty), patch.object(setup.sys.stdout, "isatty", return_value=tty), patch("builtins.input", return_value=answer):
                self.assertEqual(setup.main(["--directory", str(self.directory), "--apply"]), 1)
            self.assertFalse((self.directory / setup.LOCK).exists())
            self.assertFalse(fixture.activations)

    def test_missing_key_plan_does_not_generate_and_generation_is_exclusive_synthetic(self):
        fixture = self.fixture()
        fixture.fixture_key.unlink()
        plan = fixture.plan()
        self.assertFalse(plan["key_exists"])
        with patch.object(setup.os, "urandom", return_value=b"x" * 32) as random, patch.object(setup.os, "fchown"):
            fixture.provision(plan)
            self.assertEqual(fixture.fixture_key.read_bytes(), b"x" * 32)
            random.assert_called_once_with(32)
            with self.assertRaises(FileExistsError):
                fixture.provision(plan)
            random.assert_called_once_with(32)
        self.assertEqual(stat.S_IMODE(fixture.fixture_key.stat().st_mode), 0o640)

    def test_existing_key_is_never_read_or_rotated_by_provision(self):
        fixture = self.fixture()
        plan = fixture.plan()
        with patch.object(setup.os, "urandom", side_effect=AssertionError("rotation")), patch.object(Path, "read_bytes", side_effect=AssertionError("secret read")):
            fixture.provision(plan)

    def test_pull_label_failure_precedes_backups_or_config_mutation(self):
        fixture = self.fixture(mode="api")
        for attribute, value in (("image_revision", "b" * 40), ("image_source", "https://invalid.example"), ("image_mode", "payment_links")):
            with self.subTest(attribute=attribute):
                plan = fixture.plan()
                before = self.tree()
                old = getattr(fixture, attribute)
                setattr(fixture, attribute, value)
                with self.assertRaises(setup.Error):
                    fixture.apply(plan)
                setattr(fixture, attribute, old)
                self.assertEqual(self.tree(), before)
                self.assertEqual(fixture.packaged, 0)

    def test_packager_pull_or_label_failure_precedes_backups_key_and_config_mutation(self):
        fixture = self.fixture()
        fixture.fixture_key.unlink()
        for attribute, value in (("fail_packager_pull", True),
                                 ("packager_revision", "b" * 40),
                                 ("packager_source", "https://invalid.example"),
                                 ("packager_role", "game-audio"),
                                 ("packager_image", "game-audio-packager:main")):
            with self.subTest(attribute=attribute):
                plan = fixture.plan()
                before = self.tree()
                original = getattr(fixture, attribute)
                setattr(fixture, attribute, value)
                with patch.object(fixture, "snapshot") as snapshot, \
                        patch.object(fixture, "provision") as provision, \
                        patch.object(setup.os, "urandom", side_effect=AssertionError("key generated")), \
                        self.assertRaises(setup.Error):
                    fixture.apply(plan)
                setattr(fixture, attribute, original)
                snapshot.assert_not_called()
                provision.assert_not_called()
                self.assertEqual(self.tree(), before)
                self.assertEqual(fixture.packaged, 0)
                self.assertEqual(fixture.activations, [])

    def test_helper_is_prepared_before_snapshot_but_never_a_serving_baseline(self):
        fixture = self.fixture(mode="api")
        plan = fixture.plan()
        snapshot = fixture.snapshot
        def checked_snapshot(current_plan, images):
            inspect = ("docker", ("image", "inspect",
                                  setup.update.REGISTRY + "game-audio-packager:sha-" + plan["revision"]))
            self.assertIn(inspect, fixture.calls)
            self.assertEqual(set(images), {setup.WEB, setup.API, setup.AUDIO})
            state = snapshot(current_plan, images)
            self.assertEqual(set(state["baselines"]), set(images))
            return state
        with patch.object(fixture, "snapshot", side_effect=checked_snapshot):
            fixture.apply(plan)
        self.assertEqual(fixture.packaged_images, [fixture.packager_image])

    def test_reviewed_source_change_during_helper_preparation_stops_before_mutation(self):
        fixture = self.fixture()
        plan = fixture.plan()
        before = self.tree()
        prepare = fixture.prepare_packager
        def changed_source(revision):
            image = prepare(revision)
            fixture.revision = "b" * 40
            return image
        with patch.object(fixture, "prepare_packager", side_effect=changed_source), \
                patch.object(fixture, "snapshot") as snapshot, \
                self.assertRaisesRegex(setup.Error, "reviewed checkout changed"):
            fixture.apply(plan)
        snapshot.assert_not_called()
        self.assertEqual(self.tree(), before)
        self.assertEqual(fixture.packaged, 0)

    def test_packaging_failure_restores_configuration_without_activation(self):
        fixture = self.fixture()
        plan = fixture.plan()
        fixture.fail_package = True
        with self.assertRaisesRegex(setup.Error, "previous configuration/images were restored"):
            fixture.apply(plan)
        self.assertEqual((self.directory / ".env").read_text(), plan["env_before"])
        self.assertEqual((self.directory / "docker-compose.yml").read_text(), plan["compose_before"])
        self.assertEqual(fixture.activations, [])
        self.assertFalse(fixture.read_journal()["pending"])

    def test_health_failure_rolls_back_only_new_audio_and_prior_images(self):
        fixture = self.fixture()
        plan = fixture.plan()
        fixture.fail_activate = True
        with self.assertRaisesRegex(setup.Error, "were restored"):
            fixture.apply(plan)
        self.assertEqual([images for _, images, _ in fixture.activations], [fixture.desired, plan["previous"]])
        self.assertNotIn(setup.AUDIO, fixture.containers)
        self.assertEqual(fixture.containers[setup.WEB]["Image"], plan["previous"][setup.WEB])
        removals = [call for call in fixture.calls if call[0] == "docker" and call[1][0] == "rm"]
        self.assertEqual(len(removals), 1)
        self.assertEqual(removals[0][1][1], "e" + "3" * 63)

    def test_failed_rollback_is_recoverable_with_transaction_owned_prior_image(self):
        fixture = self.fixture()
        plan = fixture.plan()
        fixture.fail_activate = fixture.fail_rollback = True
        with self.assertRaisesRegex(setup.Error, "recovery remains pending"):
            fixture.apply(plan)
        state = fixture.read_journal()
        self.assertTrue(state["pending"])
        fixture.fail_rollback = False
        fixture.rollback(state)
        self.assertFalse(fixture.read_journal()["pending"])

    def test_orphan_and_stopped_audio_are_rejected_for_legacy_compose(self):
        fixture = self.fixture()
        fixture.add_container(setup.AUDIO, "sha256:" + "5" * 64)
        with self.assertRaisesRegex(setup.Error, "already exists"):
            fixture.plan()
        fixture.containers[setup.AUDIO]["State"]["Running"] = False
        with self.assertRaisesRegex(setup.Error, "healthy"):
            fixture.plan()
        self.assertEqual(fixture.activations, [])

    def test_concurrent_container_change_retains_pending_without_overwriting(self):
        fixture = self.fixture()
        plan = fixture.plan()
        fixture.concurrent = True
        with self.assertRaisesRegex(setup.Error, "recovery remains pending"):
            fixture.apply(plan)
        self.assertEqual(fixture.activations, [])
        self.assertTrue(fixture.read_journal()["pending"])
        self.assertEqual(fixture.containers[setup.WEB]["Image"], "sha256:" + "9" * 64)

    def test_recovery_rejects_config_catalog_and_website_state_drift_before_mutating(self):
        fixture = self.fixture()
        plan = fixture.plan()
        state = fixture.snapshot(plan, fixture.desired)
        for name in (".env", "catalog", "website-state"):
            path = {".env": self.directory / ".env", "catalog": fixture.hls / "catalog.json", "website-state": fixture.state_path}[name]
            original = path.read_bytes() if path.exists() else None
            path.write_bytes(b"unrelated operator change")
            before = self.tree()
            with self.subTest(name=name), self.assertRaises(setup.Error):
                fixture.rollback(state)
            self.assertEqual(self.tree(), before)
            if original is None:
                path.unlink()
            else:
                path.write_bytes(original)

    def test_recovery_rejects_unowned_same_image_replacement(self):
        fixture = self.fixture()
        plan = fixture.plan()
        state = fixture.snapshot(plan, fixture.desired)
        state["phase"] = "activating"
        fixture.ids[setup.WEB] = "9" * 64
        fixture.add_container(setup.WEB, fixture.desired[setup.WEB])
        with self.assertRaisesRegex(setup.Error, "outside this transaction"):
            fixture.rollback(state)
        self.assertEqual(fixture.activations, [])

    def test_safe_rerun_does_not_rotate_or_recreate(self):
        fixture = self.fixture()
        fixture.apply(fixture.plan())
        fixture.activations.clear()
        before_packaged = fixture.packaged
        before_key = fixture.fixture_key.read_bytes()
        fixture.apply(fixture.plan())
        self.assertEqual(fixture.activations, [])
        self.assertEqual(fixture.packaged, before_packaged)
        self.assertEqual(fixture.fixture_key.read_bytes(), before_key)

    def test_pending_guard_blocks_all_other_updater_modes(self):
        fixture = self.fixture()
        fixture.snapshot(fixture.plan(), fixture.desired)
        for mode in ("website", "shared", "znc-cert", "game-audio-package"):
            with self.subTest(mode=mode), self.assertRaisesRegex(setup.Error, "setup-audio.py --recover"):
                setup.update.guard_pending(self.directory, mode)
        setup.update.guard_pending(self.directory, "game-audio-setup")

    def test_backup_is_private_outside_deployment_and_contains_no_key(self):
        fixture = self.fixture()
        state = fixture.snapshot(fixture.plan(), fixture.desired)
        backup = Path(state["backup"])
        self.assertEqual(backup.parent, self.home)
        self.assertEqual(stat.S_IMODE(backup.stat().st_mode), 0o700)
        self.assertEqual({file.name for file in backup.iterdir()}, {"docker-compose.yml", ".env"})
        self.assertTrue(all(stat.S_IMODE(file.stat().st_mode) == 0o600 for file in backup.iterdir()))
        self.assertNotIn(fixture.fixture_key.read_text(), fixture.journal_path.read_text())

    def test_symlink_directory_key_backup_and_parent_git_are_refused(self):
        fixture = self.fixture()
        alias = self.home / "alias"
        alias.symlink_to(self.directory, target_is_directory=True)
        with self.assertRaisesRegex(setup.Error, "symlink"):
            setup.AudioSetup(alias)
        key_alias = self.fixture_key_alias = self.home / "alias-key"
        key_alias.symlink_to(fixture.fixture_key)
        fixture.key_argument = str(key_alias)
        with self.assertRaisesRegex(setup.Error, "symlink"):
            fixture.plan()
        fixture.key_argument = str(self.directory / "private/key")
        (self.directory / ".git").mkdir()
        with self.assertRaisesRegex(setup.Error, "Git working tree"):
            fixture.plan()

    def test_docker_remote_rootless_userns_and_architecture_fail_closed(self):
        fixture = self.fixture()
        for attribute, value in (("remote", True), ("architecture", "arm64"), ("security_options", ["name=rootless"]), ("security_options", ["name=userns"])):
            old = getattr(fixture, attribute)
            setattr(fixture, attribute, value)
            with self.subTest(attribute=attribute), self.assertRaises(setup.Error):
                fixture.local_docker()
            setattr(fixture, attribute, old)

    def test_permissions_never_recurse_originals_and_require_existing_group_access(self):
        fixture = self.fixture()
        original = fixture.library / "unmodified.wav"
        original.write_bytes(b"synthetic original")
        original.chmod(0o600)
        before = original.read_bytes(), original.stat().st_mode
        with self.assertRaisesRegex(setup.Error, "group 10001"):
            setup.AudioSetup.permissions(fixture, fixture.fixture_key)
        self.assertEqual((original.read_bytes(), original.stat().st_mode), before)
        with patch.object(setup, "GROUP", os.getegid()):
            fixture.fixture_key.chmod(0o640)
            changes = setup.AudioSetup.permissions(fixture, fixture.fixture_key)
        self.assertTrue(set(item["path"] for item in changes).issubset({str(fixture.fixture_key.parent), str(fixture.library), str(fixture.hls)}))
        self.assertEqual(next(item for item in changes if item["path"] == str(fixture.hls))["after"]["mode"], 0o2750)

    def test_existing_cache_preflight_rejects_other_owner_hardlinks_and_unsafe_permissions(self):
        fixture = self.fixture()
        fixture.fixture_key.chmod(0o640)
        generated = fixture.hls / "generated-fixture"
        generated.write_bytes(b"synthetic generated cache")
        generated.chmod(0o640)
        original_stat = Path.stat
        for index, value in ((3, 2), (4, os.geteuid() + 1), (5, os.getegid() + 1),
                             (0, stat.S_IFREG | 0o660), (0, stat.S_IFREG | 0o644)):
            def unsafe_stat(path, *args, **kwargs):
                info = original_stat(path, *args, **kwargs)
                if path == generated:
                    fields = list(info)
                    fields[index] = value
                    return os.stat_result(fields)
                return info
            before = self.tree()
            with self.subTest(field=index, value=value), patch.object(setup, "GROUP", os.getegid()), \
                    patch.object(Path, "stat", unsafe_stat), \
                    self.assertRaisesRegex(setup.Error, "Existing generated .hls entries"):
                setup.AudioSetup.permissions(fixture, fixture.fixture_key)
            self.assertEqual(self.tree(), before)

    def test_existing_library_and_output_ownership_are_not_adopted_automatically(self):
        fixture = self.fixture()
        original_metadata = setup.metadata
        for target in (fixture.library, fixture.hls):
            def other_owner(path):
                result = original_metadata(path)
                if path == target:
                    result["uid"] = os.geteuid() + 1
                return result
            before = self.tree()
            with self.subTest(target=target), patch.object(setup, "GROUP", os.getegid()), \
                    patch.object(setup, "metadata", side_effect=other_owner), \
                    self.assertRaisesRegex(setup.Error, "never adopts a different owner"):
                setup.AudioSetup.permissions(fixture, fixture.fixture_key)
            self.assertEqual(self.tree(), before)

    def test_docker_bind_delimiters_in_deployment_root_fail_before_mutation(self):
        for suffix in (",invalid", "\ninvalid"):
            directory = self.home / ("bouncer" + suffix)
            directory.mkdir()
            before = self.tree()
            with self.subTest(suffix=suffix), self.assertRaisesRegex(setup.Error, "Docker bind paths"):
                setup.AudioSetup(directory)
            self.assertEqual(self.tree(), before)

    def test_recovery_confirmation_is_invalidated_by_a_changed_pending_journal(self):
        fixture = self.fixture()
        initial = fixture.snapshot(fixture.plan(), fixture.desired)
        changed = copy.deepcopy(initial)
        changed["pending"] = False
        changed["phase"] = "rolled-back"
        def user_confirms(_token):
            fixture.write_journal(changed)
        with patch.object(setup, "AudioSetup", return_value=fixture), patch.object(setup, "confirm", side_effect=user_confirms), patch.object(fixture, "rollback") as rollback:
            self.assertEqual(setup.main(["--directory", str(self.directory), "--recover", "--apply"]), 1)
            rollback.assert_not_called()

    def test_busy_common_lock_stops_before_transaction_mutation(self):
        fixture = self.fixture()
        with patch.object(setup, "AudioSetup", return_value=fixture), patch.object(setup, "confirm"), patch.object(setup.fcntl, "flock", side_effect=BlockingIOError), patch.object(fixture, "apply") as apply:
            self.assertEqual(setup.main(["--directory", str(self.directory), "--apply"]), 1)
            apply.assert_not_called()
        self.assertFalse(fixture.journal_path.exists())

    def test_journal_schema_and_backup_integrity_are_fail_closed(self):
        fixture = self.fixture()
        original = fixture.snapshot(fixture.plan(), fixture.desired)
        mutations = [lambda state: state.update(project=42), lambda state: state.update(version=True),
                     lambda state: state.update(files=list(state["files"])),
                     lambda state: state["files"][".env"].update(mode=True),
                     lambda state: state.update(phase="complete"),
                     lambda state: state.update(backup=str(self.directory / (".bouncer-audio-backup-" + "a" * 32)))]
        for mutate in mutations:
            state = copy.deepcopy(original)
            mutate(state)
            fixture.write_journal(state)
            with self.subTest(state=state), self.assertRaises(setup.Error):
                fixture.read_journal()
        fixture.write_journal(original)
        (Path(original["backup"]) / ".env").write_text("changed backup")
        with self.assertRaisesRegex(setup.Error, "backup changed"):
            fixture.read_journal()

    def test_config_symlink_after_plan_is_not_followed(self):
        fixture = self.fixture()
        plan = fixture.plan()
        original = self.directory / ".env"
        moved = self.directory / "moved-env"
        original.rename(moved)
        original.symlink_to(moved)
        with self.assertRaisesRegex(setup.Error, "symlink"):
            fixture.check_baselines(plan)
        self.assertEqual(fixture.activations, [])

    def test_setup_shell_environment_does_not_override_routing_or_tools(self):
        with patch.dict(os.environ, {"STORE_DOMAIN": "other.invalid", "STORE_HOSTS": "other.invalid", "PATH": "/untrusted", "NODE_OPTIONS": "--inspect", "DOCKER_HOST": "ssh://other"}):
            fixture = self.fixture()
        self.assertEqual(fixture.env["PATH"], setup.TOOL_PATH)
        self.assertTrue({"STORE_DOMAIN", "STORE_HOSTS", "NODE_OPTIONS", "DOCKER_HOST"}.isdisjoint(fixture.env))

    def test_raw_checkout_verification_never_uses_status_diff_or_filters(self):
        fixture = self.fixture()
        for name in setup.REVIEWED:
            path = fixture.checkout / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b"synthetic reviewed source\n")
            path.chmod(0o644)
        tracked = {}
        for name in setup.REVIEWED:
            data = (fixture.checkout / name).read_bytes()
            tracked[name] = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
        commands = []
        def git(*args):
            commands.append(args)
            if args == ("rev-parse", "--show-toplevel"):
                return str(fixture.checkout) + "\n"
            if args == ("rev-parse", "HEAD"):
                return "a" * 40 + "\n"
            if args == ("ls-tree", "-r", "-z", "--full-tree", "a" * 40):
                return "".join(f"100644 blob {blob}\t{name}\0" for name, blob in tracked.items())
            if args == ("ls-files", "--stage", "-z"):
                return "".join(f"100644 {blob} 0\t{name}\0" for name, blob in tracked.items())
            if args[0] in ("check-ignore", "ls-files"):
                return ""
            raise AssertionError(args)
        with patch.object(fixture, "git", side_effect=git), patch.object(setup, "__file__", str(fixture.checkout / "deploy/bouncer/setup-audio.py")):
            self.assertEqual(setup.AudioSetup.reviewed_checkout(fixture), "a" * 40)
            (fixture.checkout / setup.REVIEWED[0]).write_bytes(b"unreviewed edit")
            with self.assertRaisesRegex(setup.Error, "differ from HEAD"):
                setup.AudioSetup.reviewed_checkout(fixture)
        self.assertTrue({"status", "diff", "hash-object"}.isdisjoint({args[0] for args in commands}))

    def test_noncanonical_audio_image_override_is_not_silently_changed(self):
        fixture = self.fixture()
        with (self.directory / ".env").open("a") as output:
            output.write("GYARUINTHEMIX_GAME_AUDIO_IMAGE=other/image:custom\n")
        before = self.tree()
        with self.assertRaisesRegex(setup.Error, "refusing to overwrite"):
            fixture.plan()
        self.assertEqual(self.tree(), before)

    def test_unwritable_existing_generated_directory_is_preflight_failure(self):
        fixture = self.fixture()
        with patch.object(setup, "GROUP", os.getegid()), patch.object(setup.os, "access", return_value=False), self.assertRaisesRegex(setup.Error, "write/traverse"):
            setup.AudioSetup.permissions(fixture, fixture.fixture_key)

    def test_crlf_env_round_trip_and_comment_preservation(self):
        fixture = self.fixture()
        path = self.directory / ".env"
        path.write_bytes(path.read_bytes().replace(b"\n", b"\r\n"))
        fixture.apply(fixture.plan())
        self.assertNotIn(b"\n", path.read_bytes().replace(b"\r\n", b""))


class PermissionPreparationTests(unittest.TestCase):
    """Real Git, but only disposable synthetic files and mocked terminal approval."""
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.home = Path(self.temporary.name)
        self.directory = self.home / "bouncer"
        self.checkout = self.directory / "gyaruinthemix"
        self.checkout.mkdir(parents=True)
        self.names = (*setup.REVIEWED, ".gitignore", "src/nested/file.js", "assets/site.svg")
        for name in self.names:
            path = self.checkout / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("/assets/music/\n" if name == ".gitignore" else "synthetic reviewed fixture\n")
            path.chmod(0o644)
        self.run_git("init", "-q")
        self.run_git("add", "--", *self.names)
        self.run_git("-c", "user.name=Synthetic Test", "-c", "user.email=fixture@example.invalid",
                     "-c", "core.hooksPath=/dev/null", "commit", "-qm", "Synthetic fixture")
        self.fixture = setup.AudioSetup(self.directory)
        self.library = self.checkout / "assets/music"
        self.library.mkdir()
        (self.library / "original.wav").write_bytes(b"synthetic original, not media")
        (self.library / "original.wav").chmod(0o600)
        (self.checkout / "untracked/nested").mkdir(parents=True)
        (self.checkout / "untracked/nested/keep").write_text("untracked fixture")
        self.targets = [self.checkout / name for name in ("deploy", "game-audio", "src", "assets", "deploy/bouncer", "game-audio/scripts", "src/nested")]
        for path in self.targets:
            path.chmod(0o775)
        # These excluded directories are deliberately writable; never scan or fix them.
        for path in (self.library, self.checkout / "untracked", self.checkout / ".git"):
            path.chmod(0o775)
        self.file_patch = patch.object(setup, "__file__", str(self.checkout / setup.REVIEWED[0]))
        self.file_patch.start()
        self.addCleanup(self.file_patch.stop)
        self.output = io.StringIO()
        self.stdout = contextlib.redirect_stdout(self.output)
        self.stdout.__enter__()
        self.addCleanup(self.stdout.__exit__, None, None, None)

    def run_git(self, *args):
        return subprocess.run(["git", "-C", str(self.checkout), *args], check=True,
                              capture_output=True, text=True).stdout

    def snapshot(self):
        return {str(path.relative_to(self.home)): (path.lstat().st_mode, path.lstat().st_uid,
                path.lstat().st_gid, path.read_bytes() if path.is_file() and not path.is_symlink() else None)
                for path in self.home.rglob("*")}

    def test_read_only_plan_lists_all_targets_and_missing_gid_without_docker(self):
        before = self.snapshot()
        with patch.object(setup.os, "urandom", side_effect=AssertionError("key generation")), \
                patch.object(self.fixture, "docker", side_effect=AssertionError("Docker called")), \
                patch.object(setup, "AudioSetup", return_value=self.fixture), \
                patch.object(setup.os, "getgroups", return_value=[]), \
                patch.object(setup.os, "getegid", return_value=1000):
            self.assertEqual(setup.main(["--directory", str(self.directory), "--prepare-permissions"]), 0)
        self.assertEqual(self.snapshot(), before)
        text = self.output.getvalue()
        for path in self.targets:
            self.assertIn(repr(str(path)) + ": 0775 -> 0755", text)
        self.assertIn("GID 10001: MISSING", text)
        self.assertIn("Runtime files:", text)
        self.assertIn("Key/media:", text)
        self.assertFalse((self.directory / setup.LOCK).exists())

    def test_apply_exact_finite_directories_preserves_files_groups_and_is_idempotent(self):
        before = self.snapshot()
        plan = self.fixture.permission_plan()
        self.assertEqual({item["path"] for item in plan["changes"]}, {str(path) for path in self.targets})
        self.fixture.apply_permissions(plan)
        after = self.snapshot()
        for name, old in before.items():
            target = self.home / name
            expected = ((old[0] & ~0o020), *old[1:]) if target in self.targets else old
            self.assertEqual(after[name], expected, name)
        self.assertEqual(self.fixture.permission_plan()["changes"], [])
        with patch.object(setup, "AudioSetup", return_value=self.fixture), patch.object(setup, "confirm") as confirm:
            self.assertEqual(setup.main(["--directory", str(self.directory), "--prepare-permissions", "--apply"]), 0)
            confirm.assert_not_called()
        self.assertFalse((self.directory / setup.LOCK).exists())

    def test_directory_setgid_is_preserved_for_existing_member(self):
        target = self.targets[0]
        target.chmod(0o2775)
        self.fixture.apply_permissions(self.fixture.permission_plan())
        self.assertEqual(stat.S_IMODE(target.stat().st_mode), 0o2755)

    def test_setgid_foreign_group_is_rejected_before_mutation(self):
        target = self.targets[0]
        target.chmod(0o2775)
        original = os.fstat
        inode = target.stat().st_ino
        def foreign_group(descriptor):
            info = original(descriptor)
            if info.st_ino == inode:
                fields = list(info)
                fields[5] = 54321
                return os.stat_result(fields)
            return info
        with patch.object(setup.os, "fstat", foreign_group), self.assertRaisesRegex(setup.Error, "Cannot preserve setgid"):
            self.fixture.permission_plan()
        self.assertEqual(stat.S_IMODE(target.stat().st_mode), 0o2775)

    def test_world_write_foreign_owner_and_symlink_targets_stop_whole_plan(self):
        target = self.targets[-1]
        for mode in (0o777, 0o757):
            target.chmod(mode)
            with self.assertRaisesRegex(setup.Error, "not world writable"):
                self.fixture.permission_plan()
            self.assertEqual(stat.S_IMODE(self.targets[0].stat().st_mode), 0o775)
        target.chmod(0o775)
        original = os.fstat
        inode = target.stat().st_ino
        def foreign_owner(descriptor):
            info = original(descriptor)
            if info.st_ino == inode:
                fields = list(info)
                fields[4] += 1
                return os.stat_result(fields)
            return info
        with patch.object(setup.os, "fstat", foreign_owner), self.assertRaisesRegex(setup.Error, "deployment-user-owned"):
            self.fixture.permission_plan()
        target.rename(target.with_name("moved"))
        target.symlink_to(target.with_name("moved"), target_is_directory=True)
        with self.assertRaises(OSError):
            self.fixture.permission_plan()

    def test_unknown_bytes_staged_edits_and_unsafe_tracked_entries_are_rejected(self):
        source = self.checkout / "src/nested/file.js"
        source.write_text("unknown edit")
        with self.assertRaisesRegex(setup.Error, "differ from HEAD"):
            self.fixture.permission_plan()
        self.run_git("add", "--", "src/nested/file.js")
        with self.assertRaisesRegex(setup.Error, "staged edits"):
            self.fixture.permission_plan()
        for name in ("../outside", "/outside", "x//y", "x/./y", ".git/index", "assets/music/private.wav", "x\\y", "x\nname"):
            with self.subTest(name=name), self.assertRaises(setup.Error):
                setup.tracked_name(name)

    def test_file_symlink_and_hardlink_refused_without_chmod(self):
        source = self.checkout / "src/nested/file.js"
        sibling = source.with_name("untracked-copy")
        sibling.write_bytes(source.read_bytes())
        source.unlink()
        source.symlink_to(sibling)
        with self.assertRaises(OSError):
            self.fixture.permission_plan()
        source.unlink()
        os.link(sibling, source)
        with self.assertRaisesRegex(setup.Error, "singly linked non-symlink"):
            self.fixture.permission_plan()

    def test_git_metadata_modes_are_trusted_but_symlinks_and_alternates_are_refused(self):
        config = self.checkout / ".git/config"
        config.chmod(0o664)
        self.fixture.permission_plan()
        real = config.with_name("saved-config")
        config.rename(real)
        config.symlink_to(real)
        with self.assertRaisesRegex(setup.Error, "Git metadata"):
            self.fixture.permission_plan()
        config.unlink()
        real.rename(config)
        (self.checkout / ".git/objects/info/alternates").write_text("/synthetic/unsupported")
        with self.assertRaisesRegex(setup.Error, "alternate"):
            self.fixture.permission_plan()

    def test_apply_requires_confirmation_and_uses_existing_lock(self):
        with patch.object(setup, "AudioSetup", return_value=self.fixture), \
                patch.object(setup, "confirm") as confirm, patch.object(setup.fcntl, "flock", side_effect=BlockingIOError):
            self.assertEqual(setup.main(["--directory", str(self.directory), "--prepare-permissions", "--apply"]), 1)
        confirm.assert_called_once_with("PREPARE PERMISSIONS " + self.run_git("rev-parse", "HEAD").strip()[:12], permissions=True)
        self.assertTrue(all(stat.S_IMODE(path.stat().st_mode) == 0o775 for path in self.targets))

    def test_confirmation_changes_invalidate_entire_plan_before_chmod(self):
        def changed(*args, **kwargs):
            self.targets[-1].chmod(0o770)
        with patch.object(setup, "AudioSetup", return_value=self.fixture), patch.object(setup, "confirm", side_effect=changed):
            self.assertEqual(setup.main(["--directory", str(self.directory), "--prepare-permissions", "--apply"]), 1)
        self.assertEqual(stat.S_IMODE(self.targets[0].stat().st_mode), 0o775)

    def test_every_path_is_rechecked_before_first_chmod_and_files_never_changed(self):
        plan = self.fixture.permission_plan()
        self.targets[-1].chmod(0o770)
        with patch.object(setup.os, "fchmod") as chmod, self.assertRaisesRegex(setup.Error, "changed after planning"):
            self.fixture.apply_permissions(plan)
        chmod.assert_not_called()
        self.targets[-1].chmod(0o775)
        plan = self.fixture.permission_plan()
        (self.checkout / "src/nested/file.js").write_text("concurrent edit")
        with patch.object(setup.os, "fchmod") as chmod, self.assertRaisesRegex(setup.Error, "tracked file changed"):
            self.fixture.apply_permissions(plan)
        chmod.assert_not_called()

    def test_partial_failure_reports_changed_paths_and_safe_retry(self):
        plan = self.fixture.permission_plan()
        real_chmod = os.fchmod
        changed = []
        def fail_second(descriptor, mode):
            if changed:
                raise OSError("synthetic failure")
            changed.append(descriptor)
            return real_chmod(descriptor, mode)
        error = io.StringIO()
        with patch.object(setup.os, "fchmod", side_effect=fail_second), contextlib.redirect_stderr(error), self.assertRaises(OSError):
            self.fixture.apply_permissions(plan)
        self.assertIn(repr(plan["changes"][0]["path"]), error.getvalue())
        retry = self.fixture.permission_plan()
        self.assertEqual(len(retry["changes"]), len(plan["changes"]) - 1)
        self.fixture.apply_permissions(retry)
        self.assertFalse(self.fixture.permission_plan()["changes"])

    def test_planning_fifo_swap_is_nonblocking_and_rejected_before_hashing(self):
        source = self.checkout / "src/nested/file.js"
        original = os.open
        def fifo_swap(path, flags, *args, **kwargs):
            if path == "file.js":
                self.assertTrue(flags & os.O_NONBLOCK)
                self.assertIsNotNone(kwargs.get("dir_fd"))
                source.unlink()
                os.mkfifo(source)
            return original(path, flags, *args, **kwargs)
        with patch.object(setup.os, "open", side_effect=fifo_swap), self.assertRaisesRegex(setup.Error, "ordinary"):
            self.fixture.permission_plan()
        self.assertEqual(stat.S_IMODE(self.targets[0].stat().st_mode), 0o775)

    def test_planning_ancestor_swap_is_detected_without_following_symlink(self):
        source = self.checkout / "src"
        moved = self.home / "moved-src"
        original = os.open
        def ancestor_swap(path, flags, *args, **kwargs):
            if path == "nested":
                source.rename(moved)
                source.symlink_to(moved, target_is_directory=True)
            return original(path, flags, *args, **kwargs)
        with patch.object(setup.os, "open", side_effect=ancestor_swap), self.assertRaisesRegex(setup.Error, "changed after planning"):
            self.fixture.permission_plan()
        self.assertEqual(stat.S_IMODE(moved.stat().st_mode), 0o775)

    def test_revision_is_pinned_and_rechecked_at_end_of_snapshot(self):
        original = self.fixture.git
        heads = []
        commands = []
        def change_revision(*args):
            commands.append(args)
            if args == ("rev-parse", "HEAD"):
                heads.append(True)
                if len(heads) > 1:
                    return "f" * 40 + "\n"
            return original(*args)
        with patch.object(self.fixture, "git", side_effect=change_revision), self.assertRaisesRegex(setup.Error, "revision/index changed"):
            self.fixture.permission_plan()
        tree_command = next(command for command in commands if command[0] == "ls-tree")
        self.assertNotEqual(tree_command[-1], "HEAD")
        self.assertEqual(len(tree_command[-1]), 40)

    def test_apply_detects_rename_after_first_change_without_chmodding_moved_target(self):
        plan = self.fixture.permission_plan()
        source = self.checkout / "src/nested"
        moved = self.home / "moved-nested"
        original = os.fchmod
        calls = []
        def mutate_after_first(descriptor, mode):
            original(descriptor, mode)
            calls.append(descriptor)
            source.rename(moved)
            source.symlink_to(moved, target_is_directory=True)
        with patch.object(setup.os, "fchmod", side_effect=mutate_after_first), self.assertRaisesRegex(setup.Error, "changed after planning"):
            self.fixture.apply_permissions(plan)
        self.assertEqual(len(calls), 1)
        self.assertEqual(stat.S_IMODE(moved.stat().st_mode), 0o775)

    def test_keyboard_interrupt_after_chmod_reports_partial_progress_and_closes_fds(self):
        plan = self.fixture.permission_plan()
        original = os.fchmod
        used = []
        def interrupt_after_change(descriptor, mode):
            original(descriptor, mode)
            used.append(descriptor)
            raise KeyboardInterrupt()
        error = io.StringIO()
        with patch.object(setup.os, "fchmod", side_effect=interrupt_after_change), contextlib.redirect_stderr(error), self.assertRaises(KeyboardInterrupt):
            self.fixture.apply_permissions(plan)
        self.assertIn(repr(plan["changes"][0]["path"]), error.getvalue())
        with self.assertRaises(OSError):
            os.fstat(used[0])
        self.assertEqual(len(self.fixture.permission_plan()["changes"]), len(plan["changes"]) - 1)

    def test_unsafe_critical_source_modes_are_reported_without_changing_files(self):
        source = self.checkout / setup.REVIEWED[0]
        source.chmod(0o664)
        plan = self.fixture.permission_plan()
        self.fixture.show_permission_plan(plan)
        text = self.output.getvalue()
        self.assertIn("Source-file access review: " + repr(str(source)), text)
        self.assertIn("mode=0664", text)
        self.fixture.apply_permissions(plan)
        self.assertEqual(stat.S_IMODE(source.stat().st_mode), 0o664)

    def test_pending_audio_transaction_blocks_preparation_before_changes(self):
        (self.directory / setup.JOURNAL).write_text('{"pending":true}')
        with self.assertRaisesRegex(setup.Error, "Interrupted audio setup"):
            self.fixture.permission_plan()
        self.assertEqual(stat.S_IMODE(self.targets[0].stat().st_mode), 0o775)

    def test_modes_cannot_be_combined_and_key_argument_is_rejected(self):
        for extra in (("--recover",), ("--key-file", "/synthetic/key")):
            with self.subTest(extra=extra), self.assertRaises(SystemExit):
                setup.main(["--prepare-permissions", *extra])


class SafePathTests(unittest.TestCase):
    @contextlib.contextmanager
    def synthetic_ancestry(self, path, overrides):
        """Model metadata only; never read content or change host permissions."""
        def synthetic_stat(component, *args, **kwargs):
            self.assertIn(component, (path, *path.parents))
            uid, mode = overrides.get(component, (0, 0o755))
            kind = stat.S_IFREG if component == path else stat.S_IFDIR
            return os.stat_result((kind | mode, 0, 0, 1, uid, 1000, 0, 0, 0, 0))
        with patch.object(Path, "stat", synthetic_stat), \
                patch.object(setup.os, "geteuid", return_value=1000), \
                patch.object(Path, "open", side_effect=AssertionError("path content accessed")), \
                patch.object(setup.os, "chmod", side_effect=AssertionError("permissions changed")), \
                patch.object(setup.os, "chown", side_effect=AssertionError("ownership changed")):
            yield

    def test_owner_mismatch_names_exact_escaped_ancestor_and_expected_owner(self):
        path = Path("/synthetic/home\n\t\x1b/deployment/key")
        ancestor = path.parent.parent
        for mode in (0o755, 0o1755):
            with self.subTest(mode=mode), self.synthetic_ancestry(path, {ancestor: (2000, mode)}), \
                    self.assertRaises(setup.Error) as raised:
                setup.safe_path(path, exists=True)
            message = str(raised.exception)
            self.assertIn(f"Offending ancestor: {str(ancestor)!r};", message)
            self.assertIn("owner UID=2000;", message)
            self.assertIn(f"mode={mode:04o};", message)
            self.assertIn("expected owner UID=0 (root) or 1000 (deployment user)", message)
            self.assertFalse(any(character in message for character in "\n\t\x1b"))
            self.assertNotIn(repr(str(path)), message)

    def test_group_or_world_write_names_exact_component_even_with_allowed_owner(self):
        path = Path("/synthetic/home/deployment/key")
        for ancestor in (path.parent.parent, path.parent):
            for uid in (0, 1000):
                for mode in (0o775, 0o757, 0o777, 0o2775):
                    with self.subTest(ancestor=ancestor, uid=uid, mode=mode), \
                            self.synthetic_ancestry(path, {ancestor: (uid, mode)}), \
                            self.assertRaises(setup.Error) as raised:
                        setup.safe_path(path, exists=True)
                    message = str(raised.exception)
                    self.assertIn(f"Offending ancestor: {str(ancestor)!r};", message)
                    self.assertIn(f"owner UID={uid}; mode={mode:04o};", message)
                    self.assertIn("not group/world writable", message)

    def test_root_owned_sticky_directory_exception_is_preserved(self):
        path = Path("/synthetic/home/deployment/key")
        ancestor = path.parent.parent
        with self.synthetic_ancestry(path, {ancestor: (0, 0o1777)}):
            self.assertEqual(setup.safe_path(path, exists=True), path)
        for uid in (1000, 2000):
            with self.subTest(uid=uid), self.synthetic_ancestry(path, {ancestor: (uid, 0o1777)}), \
                    self.assertRaises(setup.Error):
                setup.safe_path(path, exists=True)


class PureHelperTests(unittest.TestCase):
    def test_exact_pre_membership_api_is_preserved_with_both_audio_layouts(self):
        for source in (legacy_compose(), CANONICAL):
            for newline in ("\n", "\r\n"):
                with self.subTest(audio_present=source == CANONICAL, newline=repr(newline)):
                    original = pre_membership_compose(source).replace("\n", newline)
                    result = setup.merge_compose(original, CANONICAL)
                    old_range = setup.entry(original.replace("\r\n", "\n"), "services", setup.API)
                    new_range = setup.entry(result.replace("\r\n", "\n"), "services", setup.API)
                    old_api = original.replace("\r\n", "\n")[slice(*old_range)]
                    new_api = result.replace("\r\n", "\n")[slice(*new_range)]
                    # Appending the audio service may add its blank-line separator,
                    # but never changes any existing API line or comment.
                    self.assertEqual(new_api.rstrip("\n"), old_api.rstrip("\n"))
                    for key in MEMBERSHIP_KEYS:
                        self.assertNotIn("      " + key + ":", result)
                    self.assertEqual(result.count("  " + setup.AUDIO + ":"), 1)
                    self.assertEqual(setup.merge_compose(result, CANONICAL), result)
                    if newline == "\r\n":
                        self.assertNotIn("\n", result.replace("\r\n", ""))

    def test_partial_or_modified_membership_api_still_rejects_drift(self):
        old = pre_membership_compose(CANONICAL)
        cases = [
            "".join(line for line in CANONICAL.splitlines(keepends=True)
                    if not line.startswith("      " + key + ":"))
            for key in MEMBERSHIP_KEYS
        ] + [
            old.replace("      STATE_DIR: /app/state\n", "      STATE_DIR: /app/state\n      MEMBER_AUTH_ENABLED: false\n"),
            old.replace("      SALES_ENABLED: ${SALES_ENABLED:-false}", "      SALES_ENABLED: true"),
            old.replace("      STATE_DIR: /app/state", "      STATE_DIR: /different"),
            old.replace("      NODE_ENV: production\n", "      NODE_ENV: production\n      NODE_ENV: production\n"),
        ]
        for changed in cases:
            with self.subTest(changed=changed), self.assertRaisesRegex(setup.Error, "drift"):
                setup.merge_compose(changed, CANONICAL)

    def test_legacy_api_allowance_is_not_applied_to_changed_canonical_membership_block(self):
        changed_canonical = CANONICAL.replace("      MEMBERSHIP_ENABLED: ${MEMBERSHIP_ENABLED:-false}",
                                              "      MEMBERSHIP_ENABLED: ${MEMBERSHIP_ENABLED:-true}")
        with self.assertRaisesRegex(setup.Error, "drift"):
            setup.merge_compose(pre_membership_compose(CANONICAL), changed_canonical)

    def test_merge_preserves_local_shared_edits_and_line_endings(self):
        original = legacy_compose().replace("container_name: znc", "container_name: operator-znc\n    # local edit")
        for newline in ("\n", "\r\n"):
            with self.subTest(newline=repr(newline)):
                result = setup.merge_compose(original.replace("\n", newline), CANONICAL)
                self.assertIn("container_name: operator-znc" + newline + "    # local edit", result)
                self.assertEqual(result.count("  " + setup.AUDIO + ":"), 1)
                self.assertEqual(setup.merge_compose(result, CANONICAL), result)

    def test_audio_setup_accepts_pre_podcast_web_without_adding_a_media_mount(self):
        old = legacy_compose()
        start, end = setup.entry(old, "services", setup.WEB)
        web = old[start:end]
        web = web[:web.index("    volumes:")] + web[web.index("    mem_limit:"):]
        web = web.replace("GYARUINTHEMIX_WEB_MEMORY_LIMIT:-128m", "GYARUINTHEMIX_WEB_MEMORY_LIMIT:-64m")
        result = setup.merge_compose(old[:start] + web + old[end:], CANONICAL)
        self.assertNotIn("/podcast-source", result)
        self.assertIn("GAME_AUDIO_ENABLED:", result)

    def test_unknown_managed_drift_fails_without_silently_overwriting(self):
        changed = legacy_compose().replace("    user: '101:101'", "    user: '0:0'")
        with self.assertRaisesRegex(setup.Error, "drift"):
            setup.merge_compose(changed, CANONICAL)

    def test_dotenv_preserves_unrelated_bytes_comments_and_profiles(self):
        text = "# note\r\nexport GAME_AUDIO_ENABLED = 'false' # retain\r\nUNRELATED=keep\r\n"
        changed = setup.change_dotenv(text, {"GAME_AUDIO_ENABLED": "true", "COMPOSE_PROFILES": "checkout-api,game-audio"})
        self.assertEqual(changed, "# note\r\nexport GAME_AUDIO_ENABLED =true # retain\r\nUNRELATED=keep\r\nCOMPOSE_PROFILES=checkout-api,game-audio\r\n")
        self.assertEqual(setup.dotenv_value("GAME_AUDIO_ENABLED='false' # note\n", "GAME_AUDIO_ENABLED"), "false")

    def test_dotenv_duplicate_interpolation_and_multiline_are_refused(self):
        for text in ("GAME_AUDIO_ENABLED=false\nGAME_AUDIO_ENABLED=true\n", "GAME_AUDIO_ENABLED=${VALUE}\n", "UNRELATED='first\nGAME_AUDIO_ENABLED=false\nlast'\n"):
            with self.subTest(text=text), self.assertRaises(setup.Error):
                setup.change_dotenv(text, {"GAME_AUDIO_ENABLED": "true"})

    def test_updater_labels_overlay_is_scoped_to_selected_images(self):
        with tempfile.TemporaryDirectory() as directory:
            updater = setup.update.Updater(directory)
            def inspect(*args):
                files = [args[index + 1] for index, value in enumerate(args) if value == "-f"]
                overlay = json.loads(Path(files[-1]).read_text())
                self.assertEqual(overlay, {"services": {setup.WEB: {"image": "sha256:" + "a" * 64, "labels": {setup.TRANSACTION_LABEL: "synthetic"}}}})
                return ""
            with patch.object(updater, "docker", side_effect=inspect):
                updater.activate({setup.WEB: "sha256:" + "a" * 64}, labels={setup.TRANSACTION_LABEL: "synthetic"})


if __name__ == "__main__":
    unittest.main()
