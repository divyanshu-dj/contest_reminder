#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for pkg in backend frontend; do
  npm --prefix "$pkg" ci --ignore-scripts --include=dev --no-audit --no-fund
done
npm --prefix backend test
frontend/node_modules/.bin/tsc -p frontend/tsconfig.app.json --noEmit
npm --prefix frontend run build
