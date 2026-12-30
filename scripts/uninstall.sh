#!/bin/bash
# Quita GLOIRE por completo. Solo desde Terminal, a propósito: sudo bash scripts/uninstall.sh
set -uo pipefail
if [ "$(id -u)" -ne 0 ]; then echo "Usa: sudo bash $0"; exit 1; fi
GUID="${SUDO_UID:-$(id -u)}"
GHOME="$(dscl . -read /Users/"${SUDO_USER:-$USER}" NFSHomeDirectory 2>/dev/null | awk '{print $2}')"
launchctl bootout system/com.gloire.daemon 2>/dev/null || true
launchctl bootout "gui/${GUID}/com.gloire.watcher" 2>/dev/null || true
# Dopamine filter: the watcher restores the user's own Color Filters on SIGTERM; belt and braces if a snapshot is still there.
UDIR="${GHOME}/Library/Application Support/Gloire"
FILTER_BIN="/Library/Application Support/Gloire/bin/gloire-filter"
if [ -f "${UDIR}/filter.previous.json" ] && [ -x "$FILTER_BIN" ]; then
  ARGS="$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print("1" if d.get("enabled") else "0", int(d.get("type",1)), "%.4f"%float(d.get("hue",1.0)), "%.4f"%float(d.get("intensity",0.4)), ("1" if d.get("grayscale") else "0") if "grayscale" in d else "")' "${UDIR}/filter.previous.json" 2>/dev/null || true)"
  # shellcheck disable=SC2086
  [ -n "$ARGS" ] && launchctl asuser "$GUID" sudo -u "#$GUID" "$FILTER_BIN" restore $ARGS >/dev/null 2>&1 || true
fi
rm -f "${UDIR}/filter.json" "${UDIR}/filter.state.json" "${UDIR}/filter.previous.json"
rm -f /Library/LaunchDaemons/com.gloire.daemon.plist "${GHOME}/Library/LaunchAgents/com.gloire.watcher.plist"
# limpiar hosts
python3 - <<'PY'
import re
p='/etc/hosts'; s=open(p).read()
s=re.sub(r'\n*# GLOIRE-BEGIN.*?# GLOIRE-END\n?', '\n', s, flags=re.S)
open(p,'w').write(s.rstrip()+'\n')
PY
dscacheutil -flushcache; killall -HUP mDNSResponder 2>/dev/null || true
rm -f "/Library/Managed Preferences/${SUDO_USER:-$USER}/com.google.Chrome.plist" /Library/Preferences/com.google.Chrome.plist
killall cfprefsd 2>/dev/null || true
rm -rf "/Library/Application Support/Gloire"
echo "GLOIRE desinstalado. Tu progreso sigue en ~/Library/Application Support/Gloire (bórralo si quieres empezar de cero)."
