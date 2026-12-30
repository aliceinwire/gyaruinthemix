#!/usr/bin/env python3
"""Update tested website images, with explicitly requested manual shared-service updates."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import secrets
import stat
import socket
import ssl
import subprocess
import sys
import tempfile
import time

SOURCE = "https://github.com/aliceinwire/gyaruinthemix"
REGISTRY = "ghcr.io/aliceinwire/gyaruinthemix-"
WEB = "gyaruinthemix-web"
API = "gyaruinthemix-api"
COMMUNITY = "gyaruinthemix-community"
AUDIO = "gyaruinthemix-game-audio"
PACKAGER = REGISTRY + "game-audio-packager"
PACKAGER_ROLE = "io.gyaruinthemix.role"
PACKAGER_RUN = "io.gyaruinthemix.packager-run"
AUDIO_GROUP = 10001
AUDIO_TIMEOUT = 600
AUDIO_SECRET = "gyaruinthemix_game_audio_signing_key"
RELEASE_LABEL = "io.gyaruinthemix.release"
COMPONENTS = {"web", "web-api", "api", "game-audio", "game-audio-packager"}


def validate_release_manifest(value):
    if (not isinstance(value, dict) or set(value) != {"schema", "revision", "components"} or
            type(value["schema"]) is not int or value["schema"] != 1 or
            not isinstance(value["revision"], str) or not re.fullmatch(r"[0-9a-f]{40}", value["revision"]) or
            not isinstance(value["components"], dict) or set(value["components"]) != COMPONENTS):
        raise UpdateError("Invalid release manifest; no images were activated.")
    for entry in value["components"].values():
        if (not isinstance(entry, dict) or set(entry) != {"digest", "revision", "input"} or
                not isinstance(entry["digest"], str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", entry["digest"]) or
                not isinstance(entry["revision"], str) or not re.fullmatch(r"[0-9a-f]{40}", entry["revision"]) or
                not isinstance(entry["input"], str) or not re.fullmatch(r"[0-9a-f]{64}", entry["input"])):
            raise UpdateError("Invalid release component; no images were activated.")
    return value


class UpdateError(RuntimeError):
    pass


class Updater:
    def __init__(self, directory, retry=False, release_manifest=False, release_revision=None):
        self.directory = Path(directory).resolve()
        self.state_path = self.directory / ".gyaruinthemix-update.json"
        self.retry = retry
        self.release_manifest = release_manifest
        self.release_revision = release_revision
        # Ignore shell-level Compose overrides; use the installed file and .env.
        self.env = {k: v for k, v in os.environ.items()
                    if not k.startswith("COMPOSE_") and not k.startswith("GYARUINTHEMIX_")
                    and not k.startswith(("GAME_AUDIO_", "AUDIO_", "COMMUNITY_"))
                    and k not in ("CHECKOUT_MODE", "DOCKER_HOST", "DOCKER_CONTEXT")}
        self.compose_args = ["compose", "--project-directory", str(self.directory),
                             "--env-file", str(self.directory / ".env"),
                             "-f", str(self.directory / "docker-compose.yml")]

    def docker(self, *args):
        result = subprocess.run(["docker", *args], cwd=self.directory, env=self.env,
                                text=True, capture_output=True, check=False, timeout=300)
        if result.returncode:
            # Docker/Compose output can include local configuration; do not log it.
            raise UpdateError(f"Docker {args[0]} failed; inspect the host locally.")
        return result.stdout

    def compose(self, *args, images=None, labels=None):
        command = list(self.compose_args)
        if images is None:
            return self.docker(*command, *args)
        # JSON is valid YAML. Immutable local IDs prevent a moving :main tag race.
        with tempfile.NamedTemporaryFile(mode="w", suffix=".json", dir=self.directory) as file:
            json.dump({"services": {name: {"image": image, **({"labels": labels} if labels else {})}
                                    for name, image in images.items()}}, file)
            file.flush()
            return self.docker(*command, "-f", file.name, *args)

    def save(self, state):
        with tempfile.NamedTemporaryFile(mode="w", dir=self.directory, delete=False) as file:
            json.dump(state, file, sort_keys=True)
            file.write("\n")
            file.flush()
            os.fsync(file.fileno())
            temporary = file.name
        os.replace(temporary, self.state_path)

    def activate(self, images, labels=None):
        self.compose("up", "-d", "--no-deps", "--no-build", "--pull", "never",
                     "--wait", "--wait-timeout", "120", *images, images=images, **({"labels": labels} if labels else {}))

    def validate_audio(self, config):
        """Only the reviewed checkout library and a separate server-only key may mount."""
        service = config["services"].get(AUDIO, {})
        environment = service.get("environment", {})
        if (service.get("profiles") != ["game-audio"] or
                environment.get("GAME_AUDIO_ENABLED") != "true" or
                environment.get("AUDIO_MEDIA_ROOT") != "/private/media/.hls" or
                environment.get("AUDIO_SIGNING_KEY_FILE") != "/run/secrets/game_audio_signing_key"):
            raise UpdateError("Review the canonical game-audio profile and environment before enabling audio updates.")
        library = self.directory / "gyaruinthemix/assets/music"
        mounts = service.get("volumes", [])
        if (len(mounts) != 1 or mounts[0].get("type") != "bind" or
                mounts[0].get("source") != str(library) or
                mounts[0].get("target") != "/private/media" or
                mounts[0].get("read_only") is not True or
                mounts[0].get("bind", {}).get("create_host_path", False) is not False):
            raise UpdateError("Audio updates require the fixed read-only gyaruinthemix/assets/music bind mount.")
        # Older Compose releases omit false create_host_path values in JSON.
        # Requiring this exact existing real directory prevents path creation
        # regardless of that serialization detail, including during recovery.
        if library.resolve() != library or not library.is_dir():
            raise UpdateError("Audio requires the existing non-symlinked checkout assets/music directory.")
        secrets = service.get("secrets", [])
        if (len(secrets) != 1 or secrets[0].get("source") != AUDIO_SECRET or
                secrets[0].get("target") != "game_audio_signing_key"):
            raise UpdateError("Audio requires its separate reviewed signing-key secret.")
        filename = config.get("secrets", {}).get(AUDIO_SECRET, {}).get("file", "")
        key = Path(filename)
        checkout = self.directory / "gyaruinthemix"
        # Inspect only path metadata, never read or print key contents. Do not
        # let a normalized path or symlink put this secret inside the checkout.
        if (not key.is_absolute() or str(key) != filename or key.resolve() != key or
                key == checkout or checkout in key.parents):
            raise UpdateError("Audio signing-key file must be an absolute normalized path outside the checkout.")
        try:
            key_stat = key.stat()
        except OSError:
            raise UpdateError("Provision the separate game-audio signing-key file before audio updates.") from None
        if not stat.S_ISREG(key_stat.st_mode) or key_stat.st_size < 32:
            raise UpdateError("Audio signing-key file must be a regular file of at least 32 bytes.")

    @staticmethod
    def validate_packaging_user():
        # Use the existing deployment identity, not root, a new account or a
        # guessed library owner. This method never changes host privileges.
        uid = os.geteuid()
        if uid == 0:
            raise UpdateError("Run audio packaging as the existing non-root deployment owner with Docker access; do not use sudo or change ownership to bypass this check.")
        return uid

    def validate_packaging_docker(self):
        context = json.loads(self.docker("context", "inspect"))[0]
        if not context["Endpoints"]["docker"]["Host"].startswith("unix://"):
            raise UpdateError("Audio packaging requires the existing local Docker context.")
        info = json.loads(self.docker("info", "--format", "{{json .}}"))
        if info.get("Architecture") not in ("amd64", "x86_64"):
            raise UpdateError("Published audio packagers require the local amd64 Docker host.")
        if any("rootless" in option or "userns" in option for option in info.get("SecurityOptions", []) or []):
            raise UpdateError("Audio packaging requires existing rootful Docker without user-namespace remapping; no account or daemon settings were changed.")
        required = ("MemoryLimit", "SwapLimit", "CpuCfsQuota", "CpuCfsPeriod", "PidsLimit")
        if any(info.get(capability) is not True for capability in required):
            raise UpdateError("Docker does not report support for every required memory, swap, CPU and PID limit; bounded audio packaging is unavailable on this daemon.")

    def prepare_packager(self, revision):
        """Pull only the dedicated, matching release; return its immutable ID."""
        if not isinstance(revision, str) or not re.fullmatch(r"[0-9a-f]{40}", revision):
            raise UpdateError("Audio packaging requires a reviewed full release revision.")
        reference = PACKAGER + ":sha-" + revision
        self.docker("pull", reference)
        image = json.loads(self.docker("image", "inspect", reference))[0]
        labels = image.get("Config", {}).get("Labels") or {}
        if (labels.get("org.opencontainers.image.source") != SOURCE or
                labels.get("org.opencontainers.image.revision") != revision or
                labels.get(PACKAGER_ROLE) != "audio-packager"):
            raise UpdateError("Audio packager source, revision or role does not match the selected release; no images were activated.")
        identifier = image.get("Id", "")
        if not re.fullmatch(r"sha256:[0-9a-f]{64}", identifier):
            raise UpdateError("Could not identify the prepared audio packager image.")
        return identifier

    def read_release_manifest(self):
        reference = REGISTRY + "release:" + ("sha-" + self.release_revision if self.release_revision else "main")
        self.docker("pull", reference)
        image = json.loads(self.docker("image", "inspect", reference))[0]
        labels = image.get("Config", {}).get("Labels") or {}
        content = labels.get(RELEASE_LABEL)
        if (labels.get("org.opencontainers.image.source") != SOURCE or
                not isinstance(content, str) or len(content) >= 16384):
            raise UpdateError("Release manifest source or content is invalid; no images were activated.")
        manifest = validate_release_manifest(json.loads(content))
        if labels.get("org.opencontainers.image.revision") != manifest["revision"]:
            raise UpdateError("Release manifest revision does not match its image.")
        if self.release_revision and manifest["revision"] != self.release_revision:
            raise UpdateError("Release manifest does not match the requested rollback revision.")
        return manifest

    def prepare_component(self, name, entry):
        if name not in COMPONENTS:
            raise UpdateError("Unknown release component.")
        reference = REGISTRY + name + "@" + entry["digest"]
        self.docker("pull", reference)
        image = json.loads(self.docker("image", "inspect", reference))[0]
        labels = image.get("Config", {}).get("Labels") or {}
        if (reference not in image.get("RepoDigests", []) or
                labels.get("org.opencontainers.image.source") != SOURCE or
                labels.get("org.opencontainers.image.revision") != entry["revision"] or
                not re.fullmatch(r"sha256:[0-9a-f]{64}", image.get("Id", ""))):
            raise UpdateError("Release component digest, source or revision does not match; no images were activated.")
        if name in ("web", "web-api") and labels.get("io.gyaruinthemix.checkout-mode") != ("api" if name == "web-api" else "payment_links"):
            raise UpdateError("Release component checkout mode does not match.")
        if name == "game-audio-packager" and labels.get(PACKAGER_ROLE) != "audio-packager":
            raise UpdateError("Release component packager role does not match.")
        return image

    def packaging_docker(self, *args, timeout=30):
        # No shell, injected environment variables, logging of private paths or
        # container output. Only the fixed Docker CLI talks to the local daemon.
        result = subprocess.run(["docker", *args], cwd=self.directory, env=self.env,
                                stdin=subprocess.DEVNULL, text=True, capture_output=True,
                                check=False, timeout=timeout)
        if result.returncode:
            raise UpdateError("Audio packager Docker operation failed; inspect the private library and helper locally. No images were activated.")
        return result.stdout

    def owned_packager(self, reference, token, image_id, *, allow_missing=False):
        # A timed-out/interrupted create may have succeeded in the daemon even
        # without CLI output. Resolve only this invocation's random exact name,
        # then verify its unguessable ownership label and immutable image ID.
        selector = ("id=" + reference if re.fullmatch(r"[0-9a-f]{64}", reference)
                    else "name=^/" + reference + "$")
        identifiers = self.packaging_docker("ps", "--all", "--quiet", "--no-trunc", "--filter", selector).split()
        if not identifiers and allow_missing:
            return None
        if len(identifiers) != 1 or not re.fullmatch(r"[0-9a-f]{64}", identifiers[0]):
            raise UpdateError("Cannot identify this invocation's audio packager; no unrelated container will be stopped.")
        identifier = identifiers[0]
        container = json.loads(self.packaging_docker("inspect", "--type", "container", identifier))[0]
        if (container.get("Id") != identifier or container.get("Image") != image_id or
                container.get("Config", {}).get("Labels", {}).get(PACKAGER_RUN) != token or
                (re.fullmatch(r"[0-9a-f]{64}", reference) and reference != identifier)):
            raise UpdateError("Audio packager ownership could not be verified; no unrelated container will be stopped.")
        return identifier

    def cleanup_packager(self, reference, token, image_id):
        identifier = self.owned_packager(reference, token, image_id, allow_missing=True)
        if identifier is None:
            return False
        # Killing a Docker CLI is not enough: stop the daemon-owned container,
        # then remove exactly its verified ID, including all child processes.
        try:
            self.packaging_docker("stop", "--time", "5", identifier, timeout=15)
        except (UpdateError, OSError, subprocess.SubprocessError):
            pass
        try:
            self.packaging_docker("rm", "--force", identifier, timeout=30)
        except (UpdateError, OSError, subprocess.SubprocessError):
            # A client timeout can hide successful daemon-side removal.
            if self.owned_packager(identifier, token, image_id, allow_missing=True) is not None:
                raise UpdateError(f"Audio helper cleanup is unconfirmed; inspect container {identifier} and the packaging lock locally before retrying. No images were activated.") from None
        return True

    def package_audio(self, image_id):
        uid = self.validate_packaging_user()
        self.validate_packaging_docker()
        if not isinstance(image_id, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", image_id):
            raise UpdateError("Audio packaging requires the prepared immutable packager image ID.")
        library = self.directory / "gyaruinthemix/assets/music"
        output = library / ".hls"
        for path in (self.directory / "gyaruinthemix", library, output):
            if path.resolve() != path or not path.is_dir():
                raise UpdateError("Audio packaging requires existing non-symlinked checkout, library and .hls directories; provision narrow access first.")
        # No recursive chown/chmod, no source-byte reads on the host, and no
        # automatic directory creation. Group 10001 is only for sidecar access.
        for path, required in ((library, 0o750), (output, 0o2750)):
            info = path.stat()
            mode = stat.S_IMODE(info.st_mode)
            if (info.st_uid != uid or mode & 0o027 or mode & required != required or
                    info.st_gid != AUDIO_GROUP):
                raise UpdateError("Audio packaging requires deployment-owned private library and group-10001 setgid .hls directories; provision narrow access without making originals public.")
        if (output / ".packaging.lock").exists() or (output / ".packaging.lock").is_symlink():
            raise UpdateError("Inspect the existing audio packaging lock locally before retrying; it is never removed automatically.")
        for parent, directories, files in os.walk(output, followlinks=False):
            for name in directories + files:
                path = Path(parent) / name
                info = path.lstat()
                required = 0o050 if stat.S_ISDIR(info.st_mode) else 0o040
                if (not (stat.S_ISDIR(info.st_mode) or stat.S_ISREG(info.st_mode)) or
                        (stat.S_ISREG(info.st_mode) and info.st_nlink != 1) or
                        info.st_uid != uid or info.st_gid != AUDIO_GROUP or
                        stat.S_IMODE(info.st_mode) & 0o027 or info.st_mode & required != required):
                    raise UpdateError("Generated audio cache contains unsafe links, ownership or permissions; inspect it locally without changing original tracks.")
        if any("," in str(path) or "\n" in str(path) for path in (library, output)):
            raise UpdateError("Audio packaging bind paths cannot contain commas or newlines.")
        # The image contains the reviewed serial/content-addressed packager and
        # its own 600-second timeout. No checkout code, key, socket or network is
        # available inside it. Only generated .hls is writable; originals are RO.
        token = secrets.token_hex(16)
        name = "bouncer-audio-packager-" + token
        reference = name
        command = ["create", "--name", name, "--label", PACKAGER_RUN + "=" + token,
                   "--restart", "no", "--pull", "never", "--network", "none", "--read-only",
                   "--cap-drop", "ALL", "--security-opt", "no-new-privileges:true",
                   "--user", f"{uid}:{AUDIO_GROUP}", "--memory", "192m", "--memory-swap", "192m",
                   "--cpus", "0.50", "--pids-limit", "64", "--ulimit", "core=0:0",
                   "--ulimit", "nofile=256:256", "--log-driver", "none",
                   "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=32m,mode=1777",
                   "--mount", f"type=bind,src={library},dst=/library/assets/music,readonly",
                   "--mount", f"type=bind,src={output},dst=/library/assets/music/.hls", image_id]
        handlers = {number: signal.getsignal(number) for number in (signal.SIGINT, signal.SIGTERM)}
        attempted = False
        creation_confirmed = False

        def interrupted(_signum, _frame):
            raise UpdateError("Audio packaging interrupted; inspect its lock before retrying. No images were activated.")

        try:
            for number in handlers:
                signal.signal(number, interrupted)
            attempted = True
            identifier = self.packaging_docker(*command).strip()
            if not re.fullmatch(r"[0-9a-f]{64}", identifier):
                raise UpdateError("Audio packager creation returned an invalid container ID.")
            # Verify ownership before starting and before trusting an ID returned
            # by the CLI. On uncertain create, finally recovers by unique name.
            reference = self.owned_packager(identifier, token, image_id)
            creation_confirmed = True
            self.packaging_docker("start", reference)
            result = self.packaging_docker("wait", reference, timeout=AUDIO_TIMEOUT).strip()
            if result != "0":
                raise UpdateError("Audio packaging failed; inspect the private library and packaging lock locally. No images were activated.")
        except subprocess.TimeoutExpired:
            raise UpdateError("Audio packaging exceeded its bounded deadline; the helper is being stopped. Inspect its lock before retrying. No images were activated.") from None
        finally:
            try:
                if attempted:
                    # Finish exact-container cleanup even if another signal
                    # arrives. Always restore the caller's original handlers.
                    for number in handlers:
                        signal.signal(number, signal.SIG_IGN)
                    cleaned = self.cleanup_packager(reference, token, image_id)
                    if not creation_confirmed and not cleaned:
                        raise UpdateError(f"Audio helper creation outcome is uncertain; inspect helper {name} locally before retrying. It was never started by this updater; no images were activated.") from None
            finally:
                for number, handler in handlers.items():
                    signal.signal(number, handler)
        print("Enabled game-audio library refreshed with bounded serial container packaging.")

    def read_website_state(self, services):
        state = json.loads(self.state_path.read_text()) if self.state_path.exists() else {}
        if not isinstance(state, dict) or set(state) - {"previous", "pending", "current", "rejected", "revision"}:
            raise UpdateError("Website recovery state is invalid; investigate locally.")
        for field in ("previous", "pending", "current", "rejected"):
            if field not in state:
                continue
            images = state[field]
            if (not isinstance(images, dict) or not set(images).issubset({WEB, API, COMMUNITY, AUDIO}) or
                    any(not isinstance(image, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", image) for image in images.values())):
                raise UpdateError("Website recovery state contains an invalid service or image ID.")
        if state.get("pending") and (set(state.get("previous", {})) != set(services) or set(state["pending"]) != set(services)):
            raise UpdateError("Interrupted update has a different mode; restore its original configuration before recovery.")
        return state

    def run(self):
        context = json.loads(self.docker("context", "inspect"))[0]
        if not context["Endpoints"]["docker"]["Host"].startswith("unix://"):
            raise UpdateError("Use a local Docker context on the bouncer host.")
        if self.docker("info", "--format", "{{.Architecture}}").strip() not in ("x86_64", "amd64"):
            raise UpdateError("Published images currently require an amd64 Docker host; no containers were changed.")
        config = json.loads(self.compose("config", "--format", "json"))
        web = config["services"][WEB]
        mode = web.get("build", {}).get("args", {}).get("CHECKOUT_MODE", "payment_links")
        if mode not in ("payment_links", "api"):
            raise UpdateError("Unsupported CHECKOUT_MODE.")
        audio_enabled = web.get("environment", {}).get("GAME_AUDIO_ENABLED", "false")
        if audio_enabled not in ("true", "false"):
            raise UpdateError("Installed GAME_AUDIO_ENABLED must be exactly true or false.")
        community_enabled = web.get("environment", {}).get("COMMUNITY_ENABLED", "false")
        if community_enabled not in ("true", "false"):
            raise UpdateError("Installed COMMUNITY_ENABLED must be exactly true or false.")
        if mode == "api":
            self.compose_args += ["--profile", "checkout-api"]
        if community_enabled == "true":
            self.compose_args += ["--profile", "community"]
        if audio_enabled == "true":
            self.compose_args += ["--profile", "game-audio"]
        if mode == "api" or audio_enabled == "true" or community_enabled == "true":
            config = json.loads(self.compose("config", "--format", "json"))
        services = [WEB, API] if mode == "api" else [WEB]
        expected = {WEB: REGISTRY + ("web-api" if mode == "api" else "web") + ":main"}
        if mode == "api":
            expected[API] = REGISTRY + "api:main"
        if community_enabled == "true":
            if COMMUNITY not in config["services"]:
                raise UpdateError("Install the community service before enabling community updates.")
            services.append(COMMUNITY)
            expected[COMMUNITY] = REGISTRY + "api:main"
        if audio_enabled == "true":
            self.validate_audio(config)
            services.append(AUDIO)
            expected[AUDIO] = REGISTRY + "game-audio:main"
        for name in services:
            if config["services"][name]["image"] != expected[name]:
                raise UpdateError("Auto-update requires the documented matching GHCR :main images; pause the timer for a pinned release.")
        # Profiles only select updates; they do not silently stop old services.
        running = self.compose("ps", "--services", "--status", "running").split()
        if mode == "payment_links" and API in running:
            raise UpdateError("An API is still running. Finish the documented mode migration first.")
        if community_enabled == "false" and COMMUNITY in running:
            raise UpdateError("Stop the community service before disabling community updates.")
        if audio_enabled == "false" and AUDIO in running:
            raise UpdateError("Game audio is still running. Finish its documented deactivation before disabling audio updates.")
        state = self.read_website_state(services)
        if state.get("pending"):
            previous = state.get("previous", {})
            self.activate(previous)
            state["rejected"] = state.pop("pending")
            self.save(state)
            print("Recovered the previous images after an interrupted update.")
        if audio_enabled == "true":
            # Restoring a pending service transaction does not package media and
            # must remain possible if packaging-specific host support is lost.
            self.validate_packaging_user()
            self.validate_packaging_docker()
        previous = {}
        baselines = {}
        for name in services:
            identifier = self.compose("ps", "-q", name).strip()
            if not identifier or "\n" in identifier:
                raise UpdateError("Start one healthy instance of each website service before enabling updates.")
            container = json.loads(self.docker("inspect", identifier))[0]
            if (not container.get("State", {}).get("Running") or container["State"].get("Restarting") or
                    container["State"].get("Health", {}).get("Status") != "healthy"):
                raise UpdateError("Each website service must be running and healthy before it can be a rollback baseline.")
            previous[name] = container["Image"]
            baselines[name] = (identifier, container.get("RestartCount", 0), container["State"].get("StartedAt"))
        images = {}
        revisions = set()
        release = self.read_release_manifest() if self.release_manifest else None
        for name in services:
            # Both processes must use the same prepared image even if :main moves.
            if name == COMMUNITY and API in images:
                images[name] = images[API]
                continue
            if release:
                component = expected[name].removeprefix(REGISTRY).removesuffix(":main")
                image = self.prepare_component(component, release["components"][component])
            else:
                self.docker("pull", expected[name])
                image = json.loads(self.docker("image", "inspect", expected[name]))[0]
            labels = image["Config"].get("Labels") or {}
            revision = labels.get("org.opencontainers.image.revision", "")
            if labels.get("org.opencontainers.image.source") != SOURCE or not re.fullmatch(r"[0-9a-f]{40}", revision):
                raise UpdateError("Image source/revision labels do not match the trusted release pipeline.")
            if name == WEB and labels.get("io.gyaruinthemix.checkout-mode") != mode:
                raise UpdateError("Web image checkout mode does not match the host configuration.")
            if not re.fullmatch(r"sha256:[0-9a-f]{64}", image.get("Id", "")):
                raise UpdateError("Could not identify the prepared website image.")
            images[name] = image["Id"]
            revisions.add(revision)
        if not release and len(revisions) != 1:
            raise UpdateError("Image publication is incomplete; retry after the same revision is available for every selected service.")
        if images != previous and images == state.get("rejected") and not self.retry:
            raise UpdateError("This release previously failed health checks; waiting for a new release (or an operator --retry).")
        if audio_enabled == "true":
            packager = (self.prepare_component("game-audio-packager", release["components"]["game-audio-packager"])["Id"]
                        if release else self.prepare_packager(next(iter(revisions))))
            self.package_audio(packager)
        if images == previous:
            if release:
                state.update({"current": images, "revision": release["revision"]})
                self.save(state)
            print("Website already uses the current release.")
            return
        # A bounded packaging run may take minutes. Plain operator Docker
        # commands do not acquire our lock, so recheck the rollback baseline.
        for name in services:
            identifier = self.compose("ps", "-q", name).strip()
            container = json.loads(self.docker("inspect", identifier))[0] if identifier else {}
            current = container.get("State", {})
            if (container.get("Image") != previous[name] or not current.get("Running") or
                    current.get("Restarting") or current.get("Health", {}).get("Status") != "healthy" or
                    (identifier, container.get("RestartCount", 0), current.get("StartedAt")) != baselines[name]):
                raise UpdateError("A website service changed while images or media were prepared; investigate before rerunning.")
        self.save({"previous": previous, "pending": images})
        try:
            self.activate(images)
        except (UpdateError, subprocess.TimeoutExpired):
            # Leave pending recorded if rollback also fails: next run retries recovery.
            self.activate(previous)
            self.save({"previous": previous, "rejected": images})
            raise UpdateError("New website health checks failed. Previous images restored; this release is blocked.") from None
        self.save({"previous": previous, "current": images, "revision": release["revision"] if release else revisions.pop()})
        print("Website updated and healthy; existing proxy, companion, ZNC and Limnoria were not reconciled.")


class AudioPackager(Updater):
    """Explicit first-catalog preparation, under the same lock and installed config."""

    def run(self):
        self.validate_packaging_user()
        context = json.loads(self.docker("context", "inspect"))[0]
        if not context["Endpoints"]["docker"]["Host"].startswith("unix://"):
            raise UpdateError("Use a local Docker context on the bouncer host.")
        if self.docker("info", "--format", "{{.Architecture}}").strip() not in ("x86_64", "amd64"):
            raise UpdateError("Published images currently require an amd64 Docker host; no containers were changed.")
        config = json.loads(self.compose("config", "--format", "json"))
        web = config["services"][WEB]
        if web.get("environment", {}).get("GAME_AUDIO_ENABLED", "false") != "true":
            raise UpdateError("First enable GAME_AUDIO_ENABLED=true explicitly in the installed bouncer configuration.")
        mode = web.get("build", {}).get("args", {}).get("CHECKOUT_MODE", "payment_links")
        if mode not in ("payment_links", "api"):
            raise UpdateError("Unsupported CHECKOUT_MODE.")
        self.compose_args += ["--profile", "game-audio"]
        if mode == "api":
            self.compose_args += ["--profile", "checkout-api"]
        config = json.loads(self.compose("config", "--format", "json"))
        self.validate_audio(config)
        repositories = {WEB: REGISTRY + ("web-api" if mode == "api" else "web"), AUDIO: REGISTRY + "game-audio"}
        if mode == "api":
            repositories[API] = REGISTRY + "api"
        if self.release_manifest:
            release = self.read_release_manifest()
            for name, repository in repositories.items():
                if config["services"][name]["image"] != repository + ":main":
                    raise UpdateError("Manifest packaging requires unpinned main references; keep pinned releases in legacy mode.")
                component = repository.removeprefix(REGISTRY)
                self.prepare_component(component, release["components"][component])
            packager = self.prepare_component("game-audio-packager", release["components"]["game-audio-packager"])
            self.package_audio(packager["Id"])
            print("Game-audio catalog prepared from the selected release manifest; service containers were not changed.")
            return
        revisions = set()
        for name, repository in repositories.items():
            reference = config["services"][name]["image"]
            if not re.fullmatch(re.escape(repository) + r":(?:main|sha-[0-9a-f]{40})", reference):
                raise UpdateError("Manual audio packaging requires canonical reviewed main or SHA-tag service images.")
            self.docker("pull", reference)
            image = json.loads(self.docker("image", "inspect", reference))[0]
            labels = image.get("Config", {}).get("Labels") or {}
            revision = labels.get("org.opencontainers.image.revision", "")
            if (labels.get("org.opencontainers.image.source") != SOURCE or
                    not re.fullmatch(r"[0-9a-f]{40}", revision) or
                    (":sha-" in reference and reference != repository + ":sha-" + revision) or
                    (name == WEB and labels.get("io.gyaruinthemix.checkout-mode") != mode) or
                    not re.fullmatch(r"sha256:[0-9a-f]{64}", image.get("Id", ""))):
                raise UpdateError("Manual audio packaging service source/revision/mode does not match the reviewed release.")
            revisions.add(revision)
        if len(revisions) != 1:
            raise UpdateError("Image publication is incomplete; manual audio packaging requires the same revision for every selected service.")
        revision = revisions.pop()
        self.package_audio(self.prepare_packager(revision))
        print(f"Game-audio catalog prepared for release {revision}. Service containers were not changed; activation remains an operator step.")


SHARED_SERVICES = ("proxy", "letsencrypt-companion", "znc", "limnoria")
SHARED_REGISTRY = {"letsencrypt-companion": "jrcs/letsencrypt-nginx-proxy-companion",
                   "limnoria": "ghcr.io/linuxserver/limnoria"}
SHARED_BUILDS = {"proxy": "proxy", "znc": "znc-docker/full"}


class SharedUpdater(Updater):
    """Explicit manual shared-service updates, with startup checks (not end-to-end health)."""

    def __init__(self, directory, retry=False):
        super().__init__(directory, retry=retry)
        self.state_path = self.directory / ".bouncer-shared-update.json"
        self.grace_seconds = 15

    def validate_config(self, config, names=SHARED_SERVICES):
        for name in names:
            service = config.get("services", {}).get(name, {})
            if name in SHARED_REGISTRY:
                expected = SHARED_REGISTRY[name]
                if service.get("image") not in (expected, expected + ":latest") or service.get("build"):
                    raise UpdateError(f"Review the changed image/build definition for {name} before shared updates.")
            else:
                build = service.get("build") or {}
                if not isinstance(build, dict):
                    raise UpdateError(f"Missing local build definition for {name}.")
                context = Path(build.get("context", "")).resolve()
                if context != self.directory / SHARED_BUILDS[name] or build.get("dockerfile", "Dockerfile") != "Dockerfile":
                    raise UpdateError(f"Review the changed build location for {name} before shared updates.")
                # Local Dockerfiles and copied files remain operator-owned inputs: review
                # edits before running this manual mode. Do not accept extra build
                # secrets, remote contexts, targets or network/privilege options.
                if service.get("image") or set(build) - {"context", "dockerfile"}:
                    raise UpdateError(f"Review the changed build definition for {name} before shared updates.")

    def container(self, name, expected=None):
        identifier = self.compose("ps", "--all", "-q", name).strip()
        if not identifier or "\n" in identifier:
            raise UpdateError(f"Shared update needs exactly one existing {name} container.")
        container = json.loads(self.docker("inspect", identifier))[0]
        state = container.get("State", {})
        if not state.get("Running") or state.get("Restarting") or state.get("Dead"):
            raise UpdateError(f"{name} is not stably running; investigate before updating.")
        health = state.get("Health", {}).get("Status")
        if health is not None and health != "healthy":
            raise UpdateError(f"{name} has not passed its Docker healthcheck.")
        if expected is not None and container.get("Image") != expected:
            raise UpdateError(f"{name} is running an unexpected image; investigate the concurrent change.")
        return identifier, container

    def probe(self, name):
        if name == "proxy":
            self.compose("exec", "-T", "--interactive=false", name, "nginx", "-t")
        elif name == "znc":
            # The established listener is TLS on 33313. Test the actual mapped host
            # listener, without credentials or messages sent into an IRC network.
            service = self.config["services"][name]
            ports = [p for p in service.get("ports", [])
                     if isinstance(p, dict) and p.get("target") == 33313 and p.get("protocol", "tcp") == "tcp"]
            if len(ports) != 1:
                raise UpdateError("ZNC needs the reviewed TLS listener mapping for startup verification.")
            port = ports[0]
            host = port.get("host_ip", "0.0.0.0")
            if host in ("0.0.0.0", ""):
                host = "127.0.0.1"
            elif host == "::":
                host = "::1"
            # This is a local TLS-handshake liveness check, not PKI validation.
            # Public certificate/hostname validation remains an operator check.
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
            context.check_hostname = False
            context.verify_mode = ssl.CERT_NONE
            try:
                with socket.create_connection((host, int(port["published"])), timeout=5) as connection:
                    with context.wrap_socket(connection) as tls:
                        if not tls.getpeercert(binary_form=True):
                            raise UpdateError("ZNC TLS listener did not present a certificate.")
            except (OSError, ValueError) as error:
                raise UpdateError("ZNC local TLS startup probe failed.") from error

    def verify_startup(self, name, expected):
        identifier, container = self.container(name, expected)
        restart_count = container.get("RestartCount", 0)

        def check_container():
            current_id, current = self.container(name, expected)
            if current_id != identifier or current.get("RestartCount", 0) != restart_count:
                raise UpdateError(f"{name} restarted during startup verification.")

        # ZNC compiles local modules before opening its listener. Running alone
        # must not trigger an immediate rollback during this normal startup phase.
        ready_deadline = time.monotonic() + 120
        while True:
            check_container()
            try:
                self.probe(name)
                break
            except UpdateError:
                if time.monotonic() >= ready_deadline:
                    raise
                time.sleep(2)
        deadline = time.monotonic() + self.grace_seconds
        while time.monotonic() < deadline:
            time.sleep(min(2, max(0, deadline - time.monotonic())))
            check_container()
        self.probe(name)

    def shared_activate(self, name, image):
        self.activate({name: image})
        self.verify_startup(name, image)

    def read_state(self):
        state = json.loads(self.state_path.read_text()) if self.state_path.exists() else {}
        if not isinstance(state, dict) or set(state) - set(SHARED_SERVICES):
            raise UpdateError("Shared recovery state is invalid; investigate locally.")
        for record in state.values():
            if not isinstance(record, dict) or set(record) - {"previous", "pending", "current", "rejected"}:
                raise UpdateError("Shared recovery state is invalid; investigate locally.")
            for image in record.values():
                if not isinstance(image, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", image):
                    raise UpdateError("Shared recovery state contains an invalid image ID.")
            if record.get("pending") and not record.get("previous"):
                raise UpdateError("Shared recovery state is missing its previous image.")
        return state

    def recover(self, state):
        for name in SHARED_SERVICES:
            record = state.get(name, {})
            if record.get("pending"):
                self.shared_activate(name, record["previous"])
                record["rejected"] = record.pop("pending")
                self.save(state)
                print(f"Recovered the previous {name} image after an interrupted shared update.")

    def prepare(self):
        candidates = {}
        namespace = hashlib.sha256(str(self.directory).encode()).hexdigest()[:12]
        for name in SHARED_SERVICES:
            if name in SHARED_REGISTRY:
                reference = self.config["services"][name]["image"]
                self.docker("pull", reference)
            else:
                reference = f"bouncer-updater/{namespace}-{name}:prepared"
                self.compose("build", "--pull", name, images={name: reference})
            image = json.loads(self.docker("image", "inspect", reference))[0]
            identifier = image.get("Id", "")
            if not re.fullmatch(r"sha256:[0-9a-f]{64}", identifier):
                raise UpdateError(f"Could not identify the prepared {name} image.")
            candidates[name] = identifier
        return candidates

    def run(self):
        context = json.loads(self.docker("context", "inspect"))[0]
        if not context["Endpoints"]["docker"]["Host"].startswith("unix://"):
            raise UpdateError("Use a local Docker context on the bouncer host.")
        self.config = json.loads(self.compose("config", "--format", "json"))
        self.validate_config(self.config)
        state = self.read_state()
        self.recover(state)
        baselines = {name: self.container(name) for name in SHARED_SERVICES}
        previous = {name: value[1]["Image"] for name, value in baselines.items()}
        for name in SHARED_SERVICES:
            self.probe(name)
        candidates = self.prepare()
        for name in SHARED_SERVICES:
            if candidates[name] == previous[name]:
                print(f"{name}: image unchanged; container left running.")
                continue
            if candidates[name] == state.get(name, {}).get("rejected") and not self.retry:
                raise UpdateError(f"{name} previously failed startup checks; investigate before --retry.")
        for name in SHARED_SERVICES:
            if candidates[name] == previous[name]:
                continue
            # Fail before activation if another operator changed the baseline.
            identifier, current = self.container(name, previous[name])
            baseline_id, baseline = baselines[name]
            if identifier != baseline_id or current.get("RestartCount", 0) != baseline.get("RestartCount", 0) or current.get("State", {}).get("StartedAt") != baseline.get("State", {}).get("StartedAt"):
                raise UpdateError(f"{name} changed while images were prepared; rerun after investigating.")
            state[name] = {"previous": previous[name], "pending": candidates[name]}
            self.save(state)
            try:
                self.shared_activate(name, candidates[name])
            except (UpdateError, subprocess.TimeoutExpired):
                # Failed rollback remains pending so the next shared invocation retries it.
                self.shared_activate(name, previous[name])
                state[name] = {"previous": previous[name], "rejected": candidates[name]}
                self.save(state)
                raise UpdateError(f"{name} failed startup verification; previous image restored.") from None
            state[name] = {"previous": previous[name], "current": candidates[name]}
            self.save(state)
            print(f"{name}: updated; startup checks passed. Verify real client behavior manually.")
        print("Shared updates finished. No full-stack teardown, dependency recreation or pruning was performed.")


# Only fixed commands and validated hostnames enter this helper. Keys/certificates
# stay in the existing mounted data; no certificate contents enter updater output.
CERTIFICATE_SCRIPT = r'''
set -eu
umask 077
action=$1
domain=$2
live=/znc-data/znc.pem
next=/znc-data/.znc.pem.updater-new
backup=/znc-data/.znc.pem.updater-old
case "$action" in
stage)
    test -f "$live"
    test ! -L "$live"
    test ! -L "$next"
    test ! -L "$backup"
    mode=$(stat -c '%a' "$live")
    case "$mode" in 600|640) ;; *) exit 3 ;; esac
    work=$(mktemp -d /znc-data/.znc-cert.XXXXXX)
    trap 'rm -rf "$work"' EXIT HUP INT TERM
    source=/etc/nginx/certs/$domain
    openssl pkey -in "$source/key.pem" -passin pass: -check -noout >/dev/null 2>&1
    openssl x509 -in "$source/fullchain.pem" -out "$work/leaf.pem"
    openssl verify -purpose sslserver -verify_hostname "$domain" -untrusted "$source/fullchain.pem" "$work/leaf.pem" >/dev/null 2>&1
    openssl pkey -in "$source/key.pem" -passin pass: -pubout > "$work/key.pub"
    openssl x509 -in "$work/leaf.pem" -pubkey -noout > "$work/cert.pub"
    cmp -s "$work/key.pub" "$work/cert.pub"
    cat "$source/key.pem" "$source/fullchain.pem" > "$work/combined.pem"
    # Revalidate the staged bytes, guarding against concurrent renewal.
    openssl pkey -in "$work/combined.pem" -passin pass: -pubout > "$work/combined.pub"
    openssl x509 -in "$work/combined.pem" -pubkey -noout > "$work/combined-cert.pub"
    cmp -s "$work/combined.pub" "$work/combined-cert.pub"
    openssl x509 -in "$work/combined.pem" -out "$work/staged-leaf.pem"
    openssl verify -purpose sslserver -verify_hostname "$domain" -untrusted "$work/combined.pem" "$work/staged-leaf.pem" >/dev/null 2>&1
    rm -f "$next" "$backup"
    if cmp -s "$work/combined.pem" "$live"; then
        echo unchanged
        exit 0
    fi
    chown "$(stat -c '%u:%g' "$live")" "$work/combined.pem"
    chmod "$mode" "$work/combined.pem"
    mv -f "$work/combined.pem" "$next"
    echo changed
    ;;
commit)
    test -f "$next"
    test ! -L "$next"
    test -f "$live"
    test ! -L "$live"
    test ! -L "$backup"
    work=$(mktemp -d /znc-data/.znc-cert.XXXXXX)
    trap 'rm -rf "$work"' EXIT HUP INT TERM
    cp -p "$live" "$work/old.pem"
    mv -f "$work/old.pem" "$backup"
    mv -f "$next" "$live"
    ;;
restore)
    test ! -L "$backup"
    test ! -L "$live"
    if test -f "$backup"; then
        work=$(mktemp -d /znc-data/.znc-cert.XXXXXX)
        trap 'rm -rf "$work"' EXIT HUP INT TERM
        cp -p "$backup" "$work/restored.pem"
        mv -f "$work/restored.pem" "$live"
    else
        # With no backup, staging must still exist: commit never replaced live.
        test -f "$next"
    test ! -L "$next"
    fi
    ;;
cleanup)
    rm -f "$next" "$backup"
    ;;
*) exit 2 ;;
esac
'''


class CertificateUpdater(SharedUpdater):
    def __init__(self, directory, retry=False):
        super().__init__(directory, retry=retry)
        self.state_path = self.directory / ".bouncer-znc-certificate-update.json"

    def helper(self, action, image, domain):
        identifier = self.compose("ps", "--all", "-q", "znc").strip()
        if not identifier or "\n" in identifier:
            raise UpdateError("Certificate recovery needs the existing ZNC container and its mounts.")
        return self.docker("run", "--rm", "--network", "none", "--user", "0",
                           "--volumes-from", identifier, "--entrypoint", "sh", image,
                           "-c", CERTIFICATE_SCRIPT, "certificate-update", action, domain).strip()

    def restart_znc(self, image):
        self.compose("up", "-d", "--no-deps", "--no-build", "--pull", "never",
                     "--force-recreate", "--wait", "--wait-timeout", "120", "znc",
                     images={"znc": image})
        self.verify_startup("znc", image)

    def run(self):
        context = json.loads(self.docker("context", "inspect"))[0]
        if not context["Endpoints"]["docker"]["Host"].startswith("unix://"):
            raise UpdateError("Use a local Docker context on the bouncer host.")
        self.config = json.loads(self.compose("config", "--format", "json"))
        self.validate_config(self.config, ("znc",))
        domain = self.config["services"]["znc"].get("environment", {}).get("LETSENCRYPT_HOST", "")
        if not isinstance(domain, str) or not re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?", domain) or ".." in domain:
            raise UpdateError("Certificate refresh requires one reviewed ZNC LETSENCRYPT_HOST hostname.")
        if self.state_path.exists():
            state = json.loads(self.state_path.read_text())
            if not isinstance(state, dict) or set(state) != {"image", "domain", "pending"} or state["domain"] != domain or state["pending"] is not True or not re.fullmatch(r"sha256:[0-9a-f]{64}", str(state["image"])):
                raise UpdateError("Certificate recovery state does not match the current configuration.")
            self.helper("restore", state["image"], domain)
            self.restart_znc(state["image"])
            self.state_path.unlink()
            self.helper("cleanup", state["image"], domain)
            print("Recovered the previous ZNC certificate; inspect the cause before retrying refresh.")
            return
        baseline_id, baseline = self.container("znc")
        image = baseline["Image"]
        self.probe("znc")
        result = self.helper("stage", image, domain)
        if result == "unchanged":
            print("ZNC certificate unchanged; container left running.")
            return
        if result != "changed":
            raise UpdateError("Certificate staging returned an unexpected result; no restart was requested.")
        current_id, current = self.container("znc", image)
        if current_id != baseline_id or current.get("RestartCount", 0) != baseline.get("RestartCount", 0) or current.get("State", {}).get("StartedAt") != baseline.get("State", {}).get("StartedAt"):
            raise UpdateError("ZNC changed during certificate staging; rerun after investigating.")
        self.save({"image": image, "domain": domain, "pending": True})
        try:
            self.helper("commit", image, domain)
            self.restart_znc(image)
        except (UpdateError, subprocess.TimeoutExpired):
            # If rollback fails, retain the journal for the next --znc-cert run.
            self.helper("restore", image, domain)
            self.restart_znc(image)
            self.state_path.unlink()
            self.helper("cleanup", image, domain)
            raise UpdateError("Certificate startup verification failed; previous certificate restored.") from None
        self.state_path.unlink()
        self.helper("cleanup", image, domain)
        print("ZNC certificate refreshed and startup checks passed; verify your IRC client connection.")


def guard_pending(directory, mode):
    """Do not mix another workflow with a transaction needing explicit recovery."""
    paths = {"website": ".gyaruinthemix-update.json", "shared": ".bouncer-shared-update.json",
             "znc-cert": ".bouncer-znc-certificate-update.json",
             "game-audio-setup": ".bouncer-game-audio-setup.json"}
    for owner, filename in paths.items():
        if owner == mode:
            continue
        path = Path(directory) / filename
        if path.exists():
            state = json.loads(path.read_text())
            if not isinstance(state, dict):
                raise UpdateError("Updater state is invalid; inspect it before continuing.")
            pending = any(isinstance(v, dict) and v.get("pending") for v in state.values()) if owner == "shared" else state.get("pending")
            if pending:
                if owner == "game-audio-setup":
                    raise UpdateError("Interrupted audio setup needs setup-audio.py --recover, then interactive --recover --apply; do not delete its journal.")
                instruction = "without a mode flag" if owner == "website" else f"with --{owner}"
                raise UpdateError(f"An interrupted {owner} transaction needs recovery; run the updater {instruction} first.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", default=str(Path.home() / "bouncer"))
    parser.add_argument("--retry", action="store_true", help="retry the last rejected image after operator investigation")
    parser.add_argument("--release-manifest", action="store_true", help="select immutable component digests from the published release manifest")
    parser.add_argument("--release-sha", help="select an earlier manifest revision while the scheduler is paused")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--shared", action="store_true", help="manually update only the four reviewed shared services; may briefly interrupt traffic")
    modes.add_argument("--znc-cert", action="store_true", help="validate/refresh only the ZNC certificate; restart ZNC only if changed")
    modes.add_argument("--package-game-audio", action="store_true", help="prepare the enabled audio catalog with a matching-release helper under the normal lock; never activate service containers")
    args = parser.parse_args()
    if args.release_sha and (not args.release_manifest or not re.fullmatch(r"[0-9a-f]{40}", args.release_sha)):
        parser.error("--release-sha requires --release-manifest and a full commit SHA")
    if args.shared:
        mode, updater_class = "shared", SharedUpdater
    elif args.znc_cert:
        mode, updater_class = "znc-cert", CertificateUpdater
    elif args.package_game_audio:
        mode, updater_class = "game-audio-package", AudioPackager
    else:
        mode, updater_class = "website", Updater
    updater = updater_class(args.directory, retry=args.retry)
    if args.release_manifest:
        if args.shared or args.znc_cert:
            parser.error("--release-manifest applies only to website updates or audio packaging")
        updater.release_manifest = True
        updater.release_revision = args.release_sha
    os.umask(0o077)
    try:
        with (updater.directory / ".gyaruinthemix-update.lock").open("a") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                print("Another bouncer update is already running.")
                return 0
            guard_pending(args.directory, mode)
            updater.run()
    except (UpdateError, OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
        print(f"Bouncer update stopped: {error if isinstance(error, UpdateError) else type(error).__name__}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
