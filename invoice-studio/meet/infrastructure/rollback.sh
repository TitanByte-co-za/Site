#!/bin/sh
set -eu
cd "$(dirname "$0")"
[ "$#" -eq 1 ] || { echo "Usage: sh rollback.sh PRIOR_LOCAL_IMAGE_TAG" >&2; exit 2; }
docker image inspect "titanbyte-meet:$1" >/dev/null
MEET_APP_TAG="$1" docker compose -f compose.production.yml --env-file .env up -d --no-deps --no-build --wait titanbyte
curl -fsS http://127.0.0.1:8080/api/meet/readyz
