# Webapp harness (Portal shell, headless)

The Electron rig (`rig/run.mjs`) needs a display and the desktop app's dependencies. This
harness checks the same renderer through the gateway's Webapp on a headless machine. It drives
a sandboxed Hermes (its own `HERMES_HOME`, `HOME` and XDG dirs, a mock model) in headless
Chromium, and reports what Monograph's design rules forbid.

What it does not cover: Electron-only chrome (native window buttons, the title bar overlay).
For that, use the Electron rig or the desktop app itself.

## Setup

```sh
rig/webapp/setup.sh          # sandbox, mock model on :9232, playwright-core, then deploy.sh
```

`deploy.sh` builds this checkout and installs it into the sandbox only. Run it after every edit.

## Look

```sh
node rig/webapp/shot.mjs <label> [width] [height]   # screenshot + facts + audit → $SB/shots/<label>.*
node rig/webapp/tour.mjs <prefix>                    # every rail destination, model picker, palette
python3 -I rig/webapp/field.py $SB/shots/<label>.png # the window's field colour at fixed points
```

`shot.mjs` environment:

| Variable | Effect |
| --- | --- |
| `SKIN=none` | the shell's own default skin instead of `monograph` (picked client-side, as the app does) |
| `SHELL_FORCE=classic` | load the classic shell for comparison (`?shell=classic`) |
| `NEWCHAT=1` | open a new chat first (Home and Portal's landing) |
| `SEND=1` | send one message; the mock answers with headings, lists, code, a table and a quote |
| `PROBE=probe-empty` / `probe-dock` / `probe-bg` | add that probe's output to the JSON |
| `WAIT_MS` | boot wait (default 9000) |

The audit (`audit.js`) lists every visible element painting a saturated colour, a gradient or
image, a shadow or a blur. Agent orbs are counted apart. They are agents' faces and keep their
colour, as do model and service logos.

To compare with the unchanged build, install `origin/main`'s build into the sandbox (see
`deploy.sh`) and run the same command with another label.

Paths can be moved with `MG_WEBAPP_SANDBOX`, `MG_WEBAPP_CHROME` and `MG_WEBAPP_HERMES`.
