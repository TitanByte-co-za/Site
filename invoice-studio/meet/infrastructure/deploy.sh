#!/bin/sh
set -eu
cd "$(dirname "$0")"
[ -f .env ] && [ -f livekit.yaml ] && [ -s turn-tls/fullchain.pem ] && [ -s turn-tls/privkey.pem ] || {
  echo "Configure .env, livekit.yaml and TURN certificates before deployment." >&2; exit 1;
}
docker compose -f compose.production.yml --env-file .env config -q
docker compose -f compose.production.yml --env-file .env build titanbyte
docker compose -f compose.production.yml --env-file .env up -d --wait
curl -fsS http://127.0.0.1:8080/api/meet/readyz
