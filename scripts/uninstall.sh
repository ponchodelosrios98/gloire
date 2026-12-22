#!/bin/bash
# Quita GLOIRE por completo. Solo desde Terminal, a propósito: sudo bash scripts/uninstall.sh
set -uo pipefail
if [ "$(id -u)" -ne 0 ]; then echo "Usa: sudo bash $0"; exit 1; fi
GUID="${SUDO_UID:-$(id -u)}"
GHOME="$(dscl . -read /Users/"${SUDO_USER:-$USER}" NFSHomeDirectory 2>/dev/null | awk '{print $2}')"
launchctl bootout system/com.gloire.daemon 2>/dev/null || true
launchctl bootout "gui/${GUID}/com.gloire.watcher" 2>/dev/null || true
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
