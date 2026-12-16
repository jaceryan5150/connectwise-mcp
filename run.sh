#!/usr/bin/env bash
# Portable launcher for cw-mcp-server.
# Sources a .env located next to this script, so the repo is self-contained
# on any machine. Copy .env.example -> .env and fill in your CW credentials.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$DIR/.env"

if [ ! -f "$ENV_FILE" ]; then
  echo "cw-mcp-server: missing $ENV_FILE (copy .env.example -> .env and fill it in)" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

: "${CW_COMPANY_ID:?CW_COMPANY_ID not set in $ENV_FILE}"
: "${CW_PUBLIC_KEY:?CW_PUBLIC_KEY not set in $ENV_FILE}"
: "${CW_PRIVATE_KEY:?CW_PRIVATE_KEY not set in $ENV_FILE}"
: "${CW_CLIENT_ID:?CW_CLIENT_ID not set in $ENV_FILE}"
: "${CW_SITE_URL:?CW_SITE_URL not set in $ENV_FILE}"

exec node "$DIR/dist/index.js"
