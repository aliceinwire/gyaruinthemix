#!/bin/sh
# Only the Compose edge proxy may supply the client IP. Without a resolved
# proxy, nginx keeps the connection address and ignores forwarded headers.
if [ "${COMMUNITY_ENABLED:-false}" = true ]; then
  echo '{"enabled":true}' > /tmp/community-status.json || exit 1
  getent hosts proxy | awk '$1 ~ /^[0-9a-fA-F.:]+$/ { print "set_real_ip_from " $1 ";" }'
else
  echo '{"enabled":false}' > /tmp/community-status.json || exit 1
  echo 'return 404;'
fi > /tmp/community.conf || exit 1

# Only the podcast directory delivered by the VPS enables file discovery.
if [ -d /podcast-source ]; then
  (
    while :; do
      flock /var/lib/podcast/refresh.lock node --max-old-space-size=48 /opt/podcast/index.mjs || echo 'Podcast refresh failed; keeping the last published index.' >&2
      sleep 60
    done
  ) &
fi
exec nginx "$@"
