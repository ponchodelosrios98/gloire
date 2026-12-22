import { toPlistXml, DAEMON_LABEL, WATCHER_LABEL, SYSTEM_FILES } from '@gloire/core';

export function watcherPlistXml(o: { nodeBin: string; watcherBin: string; home: string; user: string; logFile: string }): string {
  return toPlistXml({
    Label: WATCHER_LABEL,
    ProgramArguments: [o.nodeBin, o.watcherBin],
    EnvironmentVariables: { GLOIRE_HOME: o.home, GLOIRE_USER: o.user, HOME: o.home },
    RunAtLoad: true,
    KeepAlive: true,
    ProcessType: 'Interactive',
    StandardOutPath: o.logFile,
    StandardErrorPath: o.logFile,
  });
}

export function daemonPlistXml(o: { nodeBin: string; user: string; home: string; uid: number; gid: number }): string {
  return toPlistXml({
    Label: DAEMON_LABEL,
    ProgramArguments: [o.nodeBin, SYSTEM_FILES.daemonBin],
    EnvironmentVariables: {
      GLOIRE_USER: o.user,
      GLOIRE_HOME: o.home,
      GLOIRE_UID: String(o.uid),
      GLOIRE_GID: String(o.gid),
      GLOIRE_NODE: o.nodeBin,
    },
    RunAtLoad: true,
    KeepAlive: true,
    StandardOutPath: SYSTEM_FILES.daemonLog,
    StandardErrorPath: SYSTEM_FILES.daemonLog,
  });
}
