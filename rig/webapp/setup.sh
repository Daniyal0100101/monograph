#!/usr/bin/env bash
# Create (or refresh) the sandbox the webapp harness runs against, and start its two servers.
# Nothing here touches the real Hermes home: the sandbox has its own HERMES_HOME, HOME and XDG dirs,
# so its gateway is a separate process on 127.0.0.1:9231 with a mock model on 127.0.0.1:9232.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
SB=${MG_WEBAPP_SANDBOX:-$HOME/.hermes/cache/scratch/mg-portal}
H=$SB/home; U=$SB/user
mkdir -p "$H/desktop-plugins/monograph" "$H/skins" "$U/.config" "$U/.local/state" "$U/.cache" "$SB/run" "$SB/shots" "$SB/tools"
chmod 700 "$SB/run"

if [ ! -f "$H/config.yaml" ]; then
  cat > "$H/config.yaml" <<'EOF'
model:
  default: mock-model
  provider: custom
  base_url: http://127.0.0.1:9232/v1
  context_length: 64000
custom_providers:
  - name: Mock
    base_url: http://127.0.0.1:9232/v1
    key_env: OPENAI_API_KEY
auxiliary:
  title_generation:
    enabled: false
approvals:
  mode: 'off'
onboarding:
  run: false
stt:
  enabled: false
display:
  skin: monograph
webapp:
  enabled: true
  host: 127.0.0.1
  port: 9231
EOF
fi
# An inert key for the mock model; the sandbox never holds a real credential.
[ -f "$H/.env" ] || printf 'OPENAI_API_KEY=mock-sandbox-key\nMOCK_API_KEY=mock-sandbox-key\n' > "$H/.env"

# Playwright's driver only; the browser is the Chromium already under ~/.cache/ms-playwright.
[ -d "$SB/tools/node_modules/playwright-core" ] || (cd "$SB/tools" && npm init -y >/dev/null && npm i --no-audit --no-fund playwright-core >/dev/null)

# The mock model (idempotent).
if ! ss -ltn | grep -q '127.0.0.1:9232 '; then
  nohup python3 -I "$here/mock_llm.py" 9232 > "$SB/mock.log" 2>&1 &
  echo "mock model started (pid $!)"
fi

"$here/deploy.sh"
echo "sandbox ready at $SB; the first shot.mjs run starts its gateway"
