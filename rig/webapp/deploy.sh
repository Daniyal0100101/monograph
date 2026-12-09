#!/usr/bin/env bash
# Build the portal-shell worktree and install it into the SANDBOX Hermes home only.
set -euo pipefail
WT=$(cd "$(dirname "$0")/../.." && pwd)
H=${MG_WEBAPP_SANDBOX:-$HOME/.hermes/cache/scratch/mg-portal}/home
cd "$WT"
node build.mjs --release | tail -1
install -m 644 dist/plugin.js "$H/desktop-plugins/monograph/plugin.js"
install -m 644 skin/monograph.yaml "$H/skins/monograph.yaml"
sha256sum "$H/desktop-plugins/monograph/plugin.js" | cut -c1-16
