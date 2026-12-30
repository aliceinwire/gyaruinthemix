# ギャルのたまり場

The community at `/community/` works in either checkout mode. It runs a separate process from the API image, with its own 256 MiB cap (set GYARUINTHEMIX_COMMUNITY_MEMORY_LIMIT to adjust it) and state volume. It requires no Stripe keys. The web and API routes stay disabled by default.

1. Pause the updater and wait for any active run. Install the matching Compose file and updater from the [installation guide](README.md), preserving local settings. Check available memory and disk. The TLS proxy must overwrite `X-Real-IP` with the client address and allow 2 MiB requests. Restart the web container if the proxy address changes.
2. With the matching base file installed, add the community service to the same Compose project. Review the patch before applying it. It changes only the website environment, the new service and its data volume. Apply it once, and reapply after replacing the base file. If the check fails, compare the installed file with the patch and preserve local customizations.

```bash
cd ~/bouncer
git apply --check gyaruinthemix/deploy/bouncer/community.patch
git apply gyaruinthemix/deploy/bouncer/community.patch
```

3. In `~/bouncer/.env`, set `COMMUNITY_ENABLED=true`, append `community` to `COMPOSE_PROFILES` and leave `COMMUNITY_MODERATORS=` empty. Keep `STORE_DOMAIN` set to the public HTTPS hostname.
4. Start the services with matching published images and check the public endpoint, substituting your hostname.

```bash
cd ~/bouncer
docker compose config --quiet
docker compose pull gyaruinthemix-community gyaruinthemix-web
docker compose up -d --no-deps --no-build --pull never --wait gyaruinthemix-community gyaruinthemix-web
curl --fail https://YOUR_REAL_DOMAIN/api/community/health
```

Register the operator account at `/community/` and verify its handle and numeric ID in account settings. Set `COMMUNITY_MODERATORS` to the verified ID or comma-separated IDs. Never preassign an unclaimed ID. Apply additions and removals with `docker compose up -d --no-deps --no-build --pull never --wait gyaruinthemix-community`. Resume the scheduler after confirming moderator access.

Keep a single community instance. For a consistent backup, pause updates, stop `gyaruinthemix-community`, and securely snapshot its entire `gyaruinthemix_community_state` volume mounted at `/app/state`, including `community.sqlite` and any journal files. Preserve ownership `10001:10001` on restore. Start the service and recheck health before resuming updates. To disable the community, stop that service, remove its profile, set `COMMUNITY_ENABLED=false` and recreate only the web service. Keep the volume.
