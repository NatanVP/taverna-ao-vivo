#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
roda_node="$(command -v node || true)"
if [[ -z "$roda_node" ]]; then
  roda_node="$HOME/.local/share/roda-toolchain/node-v24.21.0-linux-x64/bin/node"
fi
if [[ ! -x "$roda_node" ]]; then
  echo "Instale Node.js 24 LTS para iniciar o servidor."
  exit 1
fi
exec "$roda_node" --env-file-if-exists=.env server/index.js
