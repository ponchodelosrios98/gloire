# GLOIRE — the arcade campaign against distraction

A macOS desktop app that blocks social media during your campaign hours with the strongest friction a personal Mac allows, and turns the time you don't waste into an 8-bit Napoleonic conquest of Europe. Only **YouTube** and **Spotify** pass.

![Campaign map](docs/screenshots/campaign.png)

| Focus battle | Victory |
| --- | --- |
| ![Battle](docs/screenshots/battle.png) | ![Victory](docs/screenshots/victory.png) |

## What gets blocked

Instagram, Facebook, TikTok, X/Twitter, Threads, Snapchat, Reddit, Pinterest (plus their CDNs) and the LinkedIn feed (`linkedin.com/feed`; messaging, profiles, jobs and search stay open). The list lives in `packages/core/src/blocklist.ts`.

## The three layers (all active during block hours)

| Layer | How | Why it is hard to bypass |
| --- | --- | --- |
| Chrome admin policy | Root daemon writes `URLBlocklist` / `URLAllowlist` to `/Library/Managed Preferences/<you>/com.google.Chrome.plist` | Enforced by Chrome itself, incognito included. Shows "blocked by your administrator". |
| `/etc/hosts` | Blocked hosts resolve to `0.0.0.0` between `# GLOIRE-BEGIN/END` markers | Covers every app, `curl`, and any other browser. Restored within 5 s if edited. |
| Tab watcher | User LaunchAgent polls Chrome tabs every 2 s via JXA | Redirects forbidden tabs to the **DESERTER!** page and records the attempt (-25 gloire). |

Plus: other browsers (Safari, Firefox, Arc, Brave, Edge, Opera, Orion, Vivaldi…) are killed on launch during block hours (-50 gloire). The daemon runs with `KeepAlive`, re-applies everything every 5 s, and reloads the watcher if it is unloaded.

**Napoleon's furloughs.** Two 15-minute windows a day (default **12:00** and **17:00**) when the block lifts across all three layers so you can post your content on social media. During a furlough the HUD shows **FURLOUGH** and the countdown to when the block resumes. Edit or clear the two times in Settings → Block schedule. Because a furlough grants free time, adding or moving one is a loosening and only takes effect at the next midnight; removing one tightens and applies instantly.

**There is no off switch in the app.** Loosening the schedule (later start, earlier end, fewer days, adding/moving furloughs) only takes effect at the next midnight. Tightening applies instantly. The same rule applies to turning off the browser killer.

## The game

- **Gloire** is the currency. +10 per clean hour inside block hours (no attempts), +50/+120/+250 per 25/50/90-minute focus battle, multiplied by `1 + 0.1 × min(streak, 10)`. Attempts cost -25, bypass or tampering -50.
- **Streak**: a day counts if you win ≥1 battle or bank ≥4 clean hours, with ≤2 attempts. Every 7 days you earn an **armistice** (streak shield, max 2).
- **Territories**: 24 regions from Corsica to Moscow in historical order across five worlds (Italy, The Rhine, Grande Armée, Iberia & North, Russia); cost `100 × 1.25^i`. After Moscow a sixth sci-fi world, **The Stars**, opens with 8 planets from the Moon to Andromeda. Conquer from the map (Napoleon marches there) or the Objective panel. Each owned territory pays +1 gloire of tribute per clean hour.
- **Marshals**: 20 % drop per battle (pity at 5) to recruit one of Napoleon's 26 marshals.
- **Daily orders**: three deterministic goals per day, +80 gloire when all three clear.

## Requirements

- macOS (tested on macOS 26), Google Chrome, Node.js ≥ 20 (Homebrew), [bun](https://bun.sh) for installs (npm 10.8 has a workspace resolver bug).

## Run from source

```bash
bun install
npm run dev          # builds core/daemon/watcher, then starts Electron with hot reload
```

On first launch the title screen asks to **Install the Guard**. This runs `scripts/install-daemon.sh` with administrator privileges (native password dialog) and installs:

- `/Library/LaunchDaemons/com.gloire.daemon.plist` → root daemon (`/Library/Application Support/Gloire/bin/daemon.cjs`)
- `~/Library/LaunchAgents/com.gloire.watcher.plist` → tab watcher

macOS will ask once whether **node** may control Google Chrome. Say yes (System Settings → Privacy & Security → Automation if you missed it).

Build a `.dmg` / `.app`:

```bash
npm run dist         # output in apps/desktop/release/
```

## Verify it works

```bash
sudo launchctl print system/com.gloire.daemon | head        # running
grep -c GLOIRE /etc/hosts                                   # 2 markers during block hours
open -a "Google Chrome" chrome://policy                     # URLBlocklist listed
tail -f "/Library/Application Support/Gloire/daemon.log"
```

Open `instagram.com` in Chrome during block hours: Chrome shows the policy block page, the watcher redirects the tab to the DESERTER! page within 2 s, and the Log shows -25 gloire.

## Removing it (Terminal only, on purpose)

```bash
sudo bash scripts/uninstall.sh
```

Your game progress stays in `~/Library/Application Support/Gloire/game.json`.

## Dev helpers

- `GLOIRE_FAST_TIMER=1` → battles last seconds instead of minutes.
- `GLOIRE_DRY_ROOT=/tmp/gloire-dry` → daemon and app use a fake system root (no sudo, no process killing). Used by the end-to-end checks below.
- `GLOIRE_DEV_CMDS=/path/cmd.json` → the main process executes `{ "js": "...", "shot": "/out.png" }` so screens can be driven and captured from a terminal.

```bash
npm test             # 29 unit tests: blocklist, schedule rule, points, streak reducer
```

## Layout

```
packages/core      pure TypeScript shared by everything: blocklist, schedule, points, events reducer, data
packages/daemon    root LaunchDaemon (esbuild → daemon.cjs)
packages/watcher   user LaunchAgent (esbuild → watcher.cjs) + blocked.html
apps/desktop       Electron + React + framer-motion, pixel-art UI
scripts/           install-daemon.sh (run by the app with admin rights), uninstall.sh
```
