#!/bin/bash
# Instala el daemon root y el watcher de usuario de GLOIRE.
# Uso (como root): install-daemon.sh <src_dir> <user> <home> <uid> <gid> <node_bin>
set -euo pipefail

SRC_DIR="$1"; GUSER="$2"; GHOME="$3"; GUID="$4"; GGID="$5"; NODE_BIN="$6"
SYS="/Library/Application Support/Gloire"
DAEMON_LABEL="com.gloire.daemon"
WATCHER_LABEL="com.gloire.watcher"
DAEMON_PLIST="/Library/LaunchDaemons/${DAEMON_LABEL}.plist"
WATCHER_PLIST="${GHOME}/Library/LaunchAgents/${WATCHER_LABEL}.plist"

if [ "$(id -u)" -ne 0 ]; then echo "Debe correr como root"; exit 1; fi
for f in daemon.cjs watcher.cjs blocked.html gloire-filter; do
  [ -f "${SRC_DIR}/${f}" ] || { echo "Falta ${SRC_DIR}/${f}"; exit 1; }
done
[ -x "$NODE_BIN" ] || { echo "Node no ejecutable: $NODE_BIN"; exit 1; }

mkdir -p "${SYS}/bin" "${SYS}/inbox" "${GHOME}/Library/LaunchAgents" "${GHOME}/Library/Application Support/Gloire"
cp "${SRC_DIR}/daemon.cjs" "${SYS}/bin/daemon.cjs"
cp "${SRC_DIR}/watcher.cjs" "${SYS}/bin/watcher.cjs"
cp "${SRC_DIR}/blocked.html" "${SYS}/bin/blocked.html"
cp "${SRC_DIR}/gloire-filter" "${SYS}/bin/gloire-filter"
chown -R root:wheel "${SYS}"
chmod 755 "${SYS}" "${SYS}/bin"
chmod 644 "${SYS}/bin/"*
# The dopamine-filter helper is a native binary: executable, no quarantine flag (a DMG download would
# otherwise get it killed by Gatekeeper) and an ad-hoc signature, mandatory on Apple Silicon.
chmod 755 "${SYS}/bin/gloire-filter"
xattr -c "${SYS}/bin/gloire-filter" 2>/dev/null || true
codesign --force --sign - "${SYS}/bin/gloire-filter" 2>/dev/null || true
chown "${GUID}:${GGID}" "${SYS}/inbox"
chmod 755 "${SYS}/inbox"
chown -R "${GUID}:${GGID}" "${GHOME}/Library/Application Support/Gloire"
echo "0.2.0" > "${SYS}/version"

cat > "${DAEMON_PLIST}" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key><string>${DAEMON_LABEL}</string>
	<key>ProgramArguments</key>
	<array>
		<string>${NODE_BIN}</string>
		<string>${SYS}/bin/daemon.cjs</string>
	</array>
	<key>EnvironmentVariables</key>
	<dict>
		<key>GLOIRE_USER</key><string>${GUSER}</string>
		<key>GLOIRE_HOME</key><string>${GHOME}</string>
		<key>GLOIRE_UID</key><string>${GUID}</string>
		<key>GLOIRE_GID</key><string>${GGID}</string>
		<key>GLOIRE_NODE</key><string>${NODE_BIN}</string>
	</dict>
	<key>RunAtLoad</key><true/>
	<key>KeepAlive</key><true/>
	<key>StandardOutPath</key><string>${SYS}/daemon.log</string>
	<key>StandardErrorPath</key><string>${SYS}/daemon.log</string>
</dict>
</plist>
PLIST
chown root:wheel "${DAEMON_PLIST}"; chmod 644 "${DAEMON_PLIST}"

cat > "${WATCHER_PLIST}" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key><string>${WATCHER_LABEL}</string>
	<key>ProgramArguments</key>
	<array>
		<string>${NODE_BIN}</string>
		<string>${SYS}/bin/watcher.cjs</string>
	</array>
	<key>EnvironmentVariables</key>
	<dict>
		<key>GLOIRE_HOME</key><string>${GHOME}</string>
		<key>GLOIRE_USER</key><string>${GUSER}</string>
		<key>HOME</key><string>${GHOME}</string>
	</dict>
	<key>RunAtLoad</key><true/>
	<key>KeepAlive</key><true/>
	<key>ProcessType</key><string>Interactive</string>
	<key>StandardOutPath</key><string>${GHOME}/Library/Application Support/Gloire/watcher.log</string>
	<key>StandardErrorPath</key><string>${GHOME}/Library/Application Support/Gloire/watcher.log</string>
</dict>
</plist>
PLIST
chown "${GUID}:${GGID}" "${WATCHER_PLIST}"; chmod 644 "${WATCHER_PLIST}"

# (Re)load both services. `bootout` returns before launchd has finished tearing the old instance down,
# and a `bootstrap` issued in that window fails with "5: Input/output error", so wait for the service to
# vanish and retry the bootstrap a few times.
reload_service() { # <domain> <label> <plist>
  local domain="$1" label="$2" plist="$3" i err=""
  launchctl bootout "${domain}/${label}" 2>/dev/null || true
  for i in $(seq 1 20); do launchctl print "${domain}/${label}" >/dev/null 2>&1 || break; sleep 0.5; done
  for i in 1 2 3 4 5 6; do
    if err="$(launchctl bootstrap "${domain}" "${plist}" 2>&1)"; then return 0; fi
    launchctl print "${domain}/${label}" >/dev/null 2>&1 && return 0 # it is there after all
    sleep 1
  done
  echo "Could not load ${label}: ${err}"
  return 1
}
reload_service system "${DAEMON_LABEL}" "${DAEMON_PLIST}"
reload_service "gui/${GUID}" "${WATCHER_LABEL}" "${WATCHER_PLIST}" || true
launchctl kickstart -k "system/${DAEMON_LABEL}" || true
launchctl print "system/${DAEMON_LABEL}" >/dev/null 2>&1 || { echo "The daemon did not come up; check ${SYS}/daemon.log"; exit 1; }
echo "GLOIRE guard installed."
