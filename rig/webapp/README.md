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
node rig/webapp/tour.mjs <prefix>                    # every rail destination, every Settings page, model picker, palette
node rig/webapp/tokens.mjs [portal|classic]          # custom properties that still resolve to a hue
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
colour, as do model and service logos. Colour in Monograph's soft palette (`00-tokens.css`) is
listed under `palette`, so `colour` stays the count of stray hues. The audit reads computed
colours, not filters: a hue grayed by a `filter` still counts as painted (`states.mjs` checks
the filter where it matters).

`tour.mjs` also runs `contrast.js`, which lists text under 4.5:1 on the ground it is drawn on.
`tokens.mjs` reads the live page's custom properties, so it finds stray colour in states the tour
never reaches. After a Hermes update, compare its output with the previous one. The raw palette
(`--portal-raw-*`) and the agent orbs are expected there.

## Live states

```sh
node rig/webapp/states.mjs <label> [portal,classic]   # PASS/FAIL per check; exit 1 on any FAIL
```

Seeds three chats through the mock and judges them in the real app, in both shells: a file
edit's diff carries the palette's green and red (no grayscale filter above it), a row that
needs you is still, tagged and raised while a working one is quieter, the running tool row of a
live turn reads brighter than a finished one, and the audit finds no stray colour. Shots go to
`$SB/shots/states-<label>-<shell>-*.png`. Run it after `deploy.sh`; for a before/after, deploy
`origin/main`'s build first (a stage copy built with `node build.mjs --release`).

The mock (`mock_llm.py`) answers by keyword: "use a tool" (one read-only call), "edit a file"
(`write_file`, then `patch`, on a scratch file in the sandbox; "(run N)" names it), "ask me" (a
`clarify` call: the chat needs input until it times out, a few minutes), "hold the reply" (the
stream waits `HOLD_S` seconds) and "slow tools" (one call, then `sleep SLOW_S` in the sandbox, so
a finished and a running tool row sit in one live turn).

To compare with the unchanged build, install `origin/main`'s build into the sandbox (see
`deploy.sh`) and run the same command with another label.

Paths can be moved with `MG_WEBAPP_SANDBOX`, `MG_WEBAPP_CHROME` and `MG_WEBAPP_HERMES`.
