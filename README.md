# GLOIRE — the planning wall

> *If you don't plan your year, the year will plan itself — and you probably won't like the result.*

A macOS desktop app built around Jesse Itzler's **Big Ass Calendar** method: one wall, one year, post-its for everything that matters. Goals by quarter with a target date on the calendar, battles by month, a mini adventure every eight weeks, habits to drill and a NOT to-do list. Napoleon marches along the calendar. Underneath, an uncompromising social-media blocker keeps campaign hours clean, and the only score is your **focus streak**: no points, no shop, no game to play instead of the year.

![The year](docs/screenshots/year.png)

| War room: goals by quarter | Breaking down the impossible |
| --- | --- |
| ![War room](docs/screenshots/warroom.png) | ![Milestones](docs/screenshots/milestones.png) |

| Drills | The DESERTER! page |
| --- | --- |
| ![Drills](docs/screenshots/drills.png) | ![Blocked page](docs/screenshots/blocked.png) |

## The wall

Four screens on a cork wall, plus the log and settings. Everything is a post-it: double-click to write, drag to move, right-click or `⋯` for colors and options, empty text tears it off.

| Screen | What lives there |
| --- | --- |
| **THE YEAR** | The poster: one row per month, 31 day columns with weekday initials, weekends shaded. Click a day to stick a note, drag the edges to stretch it over a range, drag the strip to move it. Campaigns sit on their target date in bold with a 🚀🎉, every battle on its day in its campaign's colour, dated adventures (🥳, orange travel paper) on their range; drag any of them to another day. The current month starts expanded, with taller lanes and full titles; click any month name on the left to expand or collapse it. In the quarter gutter you can tick a goal off or drag it onto a day to set its target date. The gutter lists each quarter's goals; the clipboard on top shows today, days left, the next battle, the next adventure and today's habit check-ins. Napoleon stands on today (or waits on Jan 1 before the year starts). |
| **THE WEEK** | The short view. Seven days with the campaigns (🚀🎉), battles (⚔, in their campaign's colour) and adventures (🥳) that land on them; click the box to mark one done, double-click to rewrite it, open its `⋯` to turn it into another kind (battle, campaign, adventure, note) or remove it, drag it to another day or hit its 📅 to send it to any date (adventures and notes keep their length), or the `+` at the foot of a day to add a battle (pick its campaign), a campaign due that day, a one-day adventure or a note right there. Below, the drills grid: every habit of the quarter × Mon–Sun check-ins (the same data as DRILLS, a check here shows there), the NOT to-do cards with a slip mark per day (both lists grow from a `+ …` line that writes straight into DRILLS; double-click a row to rename it, `✕` removes it), and the **logbook**, one journal entry per week saved in the plan. ‹ › walk to any week, past or future, and everything stays editable except days that have not happened yet. The chips on top count the week: drills checked out of possible, battles, campaigns, adventures done and slips. |
| **WAR ROOM** | Categories × quarters. Three categories come seeded (**Physical**, **Family Office**, **Handle**); rename, recolor, add or tear off any of them. Each goal is a campaign with its own paper colour (its battles wear the same colour everywhere); drag it to another quarter or category, and give it a **target date** from its menu so it appears on THE YEAR (a date in another quarter moves the goal there). Below, the milestone grid breaks every goal into monthly battles, with Napoleon on the current month. Every battle sits on a day of the calendar (the last day of its month until you pick one from its menu); moving it to another month keeps the day. |
| **DRILLS** | Six two-month tickets for **mini adventures** (one every ~8 weeks; Napoleon nags when a slot is empty), **winning habits** by quarter with a Mon–Sun check-in strip and streak flame, and the red **NOT to-do** cards counting days clean with an "I slipped" confession. |

The app ships with an example plan (the 2027 seed) so the wall is never blank. Tear it off, reload it or start blank from **Settings → Planner**, which also exports and imports the plan as JSON. The plan lives in `~/Library/Application Support/Gloire/plan.json`.

## The top bar

The HUD keeps four numbers and nothing else: the **day of the year** (`073 / 365`, or `T−3` before the year starts), **goals** done, **battles** done, **adventures** done out of six, and the **focus streak**. A day counts toward the streak when you bank four clean hours inside block hours or check three habits, with at most two blocked attempts. Every seven days earns an armistice shield (max two) that absorbs one bad day. Striking a goal off the wall throws confetti; everything else is quiet on purpose.

## Blocking

Instagram, Facebook, TikTok, X/Twitter, Threads, Snapchat, Reddit, Pinterest (plus their CDNs) and the LinkedIn feed are blocked during campaign hours with two layers. Only **YouTube** and **Spotify** pass. The list lives in `packages/core/src/blocklist.ts`.

| Layer | How | Why it is hard to bypass |
| --- | --- | --- |
| `/etc/hosts` | Blocked hosts resolve to `0.0.0.0` between `# GLOIRE-BEGIN/END` markers | Covers every app, `curl`, and any other browser. Restored within 5 s if edited. |
| Tab watcher | User LaunchAgent polls Chrome tabs every 2 s via JXA | Redirects forbidden tabs to the **DESERTER!** page and records the attempt (three in a day break the streak), and switches the dopamine filter on for 15 minutes. |

**The DESERTER! page is your wall.** Besides Napoleon, it shows why you are here: the open goals of the current quarter with their next battle, today's habit check-ins, the NOT to-do cards and the whole year calendar with every sticky, so the tab you just lost reminds you what you traded it for. The watcher renders it from `plan.json` and `game.json` (no network) and refreshes it whenever the plan or the day changes.

Plus: other browsers (Safari, Firefox, Arc, Brave, Edge, Opera, Orion, Vivaldi…) are killed on launch during block hours. The daemon runs with `KeepAlive`, re-applies everything every 5 s, and reloads the watcher if it is unloaded.

**Napoleon's furloughs.** Two 15-minute windows a day (default **12:00** and **17:00**) when the block lifts so you can post on social media. Adding or moving a furlough loosens the day and only takes effect at the next midnight; removing one applies instantly.

**There is no off switch in the app.** Loosening the schedule only takes effect at the next midnight. Tightening applies instantly. The same rule applies to turning off the browser killer.

## Dopamine filter

The iPhone trick, for the whole Mac: a **grayscale** or **red tint** over everything on screen, driven through macOS's own Accessibility → Color Filters (so it looks exactly like flipping the switch in System Settings). It is **manual only**: toggle it with **⌃⌥⌘G** from any app, from the tray checkbox, from the badge in the top bar or from **Settings → Dopamine filter**, where you also pick gray or red. GLOIRE never turns it on by schedule.

Except as a punishment: **every blocked attempt during block hours forces the filter on for 15 minutes.** The switch is locked until the penalty lifts by itself, and turning Color Filters off in System Settings gets reverted within 30 s. When the filter goes off, your own Color Filters settings come back exactly as they were (the watcher keeps a snapshot in `filter.previous.json` while it owns the display and restores it even when it is unloaded or uninstalled).

A tiny native helper, `gloire-filter`, does the talking (`packages/filter/src/filter.c`); Settings → Services → **Reinstall / update** installs it next to the watcher. Manual escape hatch if anything ever goes wrong: System Settings → Accessibility → Display → Color filters.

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

macOS will ask once whether **node** may control Google Chrome. Say yes (System Settings → Privacy & Security → Automation if you missed it). You can also enter unprotected and plan first.

Build a `.dmg` / `.app`:

```bash
npm run dist         # output in apps/desktop/release/
```

## Verify it works

```bash
sudo launchctl print system/com.gloire.daemon | head        # running
grep -c GLOIRE /etc/hosts                                   # 2 markers during block hours
tail -f "/Library/Application Support/Gloire/daemon.log"
```

Open `instagram.com` in Chrome during block hours: the host does not resolve, the watcher redirects the tab to the DESERTER! page within 2 s, and the attempt appears in the Log.

**Why there is no Chrome `URLBlocklist` layer.** Earlier versions also wrote a managed Chrome policy. On macOS 26 that plist is only read by `cfprefsd` at start-up, so every change needs `killall cfprefsd`, and after that kill a Chrome that is already running keeps its in-memory copy and nothing external (touching the file, writing its preference domain, even chrome://policy → Reload) reliably makes it re-read. Chrome went on blocking hours after the block ended. The daemon now removes any leftover policy plist once and never writes one; `/etc/hosts` (honoured by Chrome even with Secure DNS) and the tab watcher do the blocking.

## Removing it (Terminal only, on purpose)

```bash
sudo bash scripts/uninstall.sh
```

Your plan stays in `~/Library/Application Support/Gloire/plan.json` and your focus history (streak, log) in `game.json` next to it.

## Dev helpers

- `GLOIRE_FAST_TIMER=1` → battles last seconds instead of minutes.
- `GLOIRE_DRY_ROOT=/tmp/gloire-dry` → daemon and app use a fake system root (no sudo, no process killing).
- `GLOIRE_DEV_CMDS=/path/cmd.json` → the main process executes `{ "js": "...", "wait": 500, "shot": "/out.png" }`, writes the script's string result to `cmd.json.done`, so screens can be driven and captured from a terminal. `window.__gloire` exposes the store.

```bash
npm test             # 87 unit tests: blocklist, schedule rule, points, streak reducer, calendar grid, plan reducer, blocked page view, dopamine filter
npm run typecheck
python3 scripts/make-icon.py   # regenerates the app icon (pixel Napoleon on a post-it) → resources/icon.{png,svg,icns}
```

## Layout

```
packages/core      pure TypeScript shared by everything: blocklist, schedule, points, events reducer,
                   calendar helpers, plan reducer (goals/milestones/adventures/habits/anti-habits), 2027 seed
packages/daemon    root LaunchDaemon (esbuild → daemon.cjs)
packages/watcher   user LaunchAgent (esbuild → watcher.cjs) + blocked.html; owns the dopamine filter
packages/filter    gloire-filter, a 200-line C helper over the macOS Color Filters SPI (clang → dist/gloire-filter)
apps/desktop       Electron + React + framer-motion: the paper planning wall
scripts/           install-daemon.sh (run by the app with admin rights), uninstall.sh, make-icon.py
```
