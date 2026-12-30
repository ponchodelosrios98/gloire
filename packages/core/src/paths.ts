/** Rutas de archivos compartidas por daemon, watcher y app. */
export const APP_ID = 'com.gloire';
export const SYSTEM_DIR = '/Library/Application Support/Gloire';
export const SYSTEM_FILES = {
  status: `${SYSTEM_DIR}/status.json`,
  events: `${SYSTEM_DIR}/events.jsonl`,
  schedule: `${SYSTEM_DIR}/schedule.accepted.json`,
  settings: `${SYSTEM_DIR}/settings.json`,
  daemonLog: `${SYSTEM_DIR}/daemon.log`,
  daemonBin: `${SYSTEM_DIR}/bin/daemon.cjs`,
  watcherBin: `${SYSTEM_DIR}/bin/watcher.cjs`,
  /** native helper that drives the macOS Color Filters (dopamine filter) */
  filterBin: `${SYSTEM_DIR}/bin/gloire-filter`,
  version: `${SYSTEM_DIR}/version`,
} as const;

export const DAEMON_LABEL = `${APP_ID}.daemon`;
export const WATCHER_LABEL = `${APP_ID}.watcher`;
export const DAEMON_PLIST = `/Library/LaunchDaemons/${DAEMON_LABEL}.plist`;

export function userDir(home: string): string {
  return `${home}/Library/Application Support/Gloire`;
}

export function userFiles(home: string) {
  const dir = userDir(home);
  return {
    dir,
    game: `${dir}/game.json`,
    plan: `${dir}/plan.json`,
    config: `${dir}/config.json`,
    /** eventos del watcher (usuario) que el daemon consolida en events.jsonl */
    watcherEvents: `${dir}/watcher.events.jsonl`,
    watcherLog: `${dir}/watcher.log`,
    /** dopamine filter: app → watcher prefs, watcher → app state, snapshot of the user's own Color Filters */
    filter: `${dir}/filter.json`,
    filterState: `${dir}/filter.state.json`,
    filterPrevious: `${dir}/filter.previous.json`,
    watcherPlist: `${home}/Library/LaunchAgents/${WATCHER_LABEL}.plist`,
  } as const;
}

export function chromeManagedPlist(username: string): string {
  return `/Library/Managed Preferences/${username}/com.google.Chrome.plist`;
}
export const CHROME_SYSTEM_PLIST = '/Library/Preferences/com.google.Chrome.plist';

/** status.json que escribe el daemon */
export interface DaemonStatus {
  updatedAt: string;
  blocked: boolean;
  /** El bloqueo está levantado ahora por un descanso de Napoleón (no por estar fuera de horario). */
  onBreak: boolean;
  schedule: { start: string; end: string; days: number[]; breaks?: string[] };
  pendingSchedule?: { start: string; end: string; days: number[]; breaks?: string[]; effectiveFrom: string };
  minutesUntilChange: number;
  hostsOk: boolean;
  chromePolicyOk: boolean;
  watcherLoaded: boolean;
  killBypassBrowsers: boolean;
  currentHourStart: string | null;
  currentHourClean: boolean;
  version: string;
  pid: number;
}

export interface DaemonSettings {
  killBypassBrowsers: boolean;
}
