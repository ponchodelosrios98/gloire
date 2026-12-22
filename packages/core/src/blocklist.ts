/**
 * Lista de bloqueo compartida por daemon, watcher y UI.
 * Permitidos explícitamente: YouTube y Spotify (y las partes útiles de LinkedIn).
 */

export const BLOCKED_DOMAINS: readonly string[] = [
  'instagram.com',
  'cdninstagram.com',
  'facebook.com',
  'fb.com',
  'fbcdn.net',
  'tiktok.com',
  'tiktokcdn.com',
  'twitter.com',
  'x.com',
  't.co',
  'twimg.com',
  'threads.net',
  'threads.com',
  'snapchat.com',
  'reddit.com',
  'redd.it',
  'redditmedia.com',
  'redditstatic.com',
  'pinterest.com',
  'pin.it',
  'pinimg.com',
];

/** Reglas por path: el dominio sigue accesible salvo estos prefijos. */
export interface PathRule {
  host: string;
  path: string;
}

export const BLOCKED_PATHS: readonly PathRule[] = [
  { host: 'linkedin.com', path: '/feed' },
];

export const ALLOWED_DOMAINS: readonly string[] = ['youtube.com', 'spotify.com'];

/** Prefijos de subdominio que se escriben en /etc/hosts (hosts no soporta wildcards). */
const HOSTS_SUBDOMAIN_PREFIXES = ['', 'www.', 'm.', 'api.', 'i.', 'old.', 'new.', 'mobile.', 'web.', 'l.', 'business.', 'about.'];

export const HOSTS_BEGIN = '# GLOIRE-BEGIN (no editar: el daemon lo restaura solo)';
export const HOSTS_END = '# GLOIRE-END';

function normalizeHost(hostname: string): string {
  const h = hostname.toLowerCase().replace(/\.$/, '');
  return h.startsWith('www.') ? h.slice(4) : h;
}

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith('.' + domain);
}

export interface MatchResult {
  blocked: boolean;
  reason?: 'domain' | 'path';
  rule?: string;
}

/** Decide si una URL debe bloquearse. Tolera URLs sin esquema y strings raras. */
export function matchUrl(rawUrl: string): MatchResult {
  let url: URL;
  try {
    url = new URL(rawUrl.includes('://') ? rawUrl : `https://${rawUrl}`);
  } catch {
    return { blocked: false };
  }
  if (!/^https?:$/.test(url.protocol)) return { blocked: false };
  const host = normalizeHost(url.hostname);
  if (!host) return { blocked: false };

  for (const d of BLOCKED_DOMAINS) {
    if (hostMatches(host, d)) return { blocked: true, reason: 'domain', rule: d };
  }
  for (const r of BLOCKED_PATHS) {
    if (hostMatches(host, r.host)) {
      const p = url.pathname.replace(/\/+$/, '') || '/';
      if (p === r.path || p.startsWith(r.path + '/')) {
        return { blocked: true, reason: 'path', rule: `${r.host}${r.path}` };
      }
    }
  }
  return { blocked: false };
}

export function isBlockedUrl(rawUrl: string): boolean {
  return matchUrl(rawUrl).blocked;
}

/** Sección completa (con marcadores) a insertar en /etc/hosts. */
export function toHostsSection(): string {
  const lines: string[] = [HOSTS_BEGIN];
  for (const d of BLOCKED_DOMAINS) {
    for (const p of HOSTS_SUBDOMAIN_PREFIXES) {
      lines.push(`0.0.0.0 ${p}${d}`);
      lines.push(`:: ${p}${d}`);
    }
  }
  lines.push(HOSTS_END);
  return lines.join('\n');
}

/**
 * Devuelve el contenido de hosts con la sección GLOIRE puesta (section != null)
 * o quitada (section == null). Idempotente.
 */
export function applyHostsSection(current: string, section: string | null): string {
  const begin = current.indexOf(HOSTS_BEGIN);
  const end = current.indexOf(HOSTS_END);
  let base = current;
  if (begin !== -1 && end !== -1 && end > begin) {
    base = current.slice(0, begin) + current.slice(end + HOSTS_END.length);
  } else if (begin !== -1 || end !== -1) {
    // Marcador huérfano (tamper a medias): quitamos la línea suelta.
    base = current
      .split('\n')
      .filter((l) => !l.startsWith('# GLOIRE-'))
      .join('\n');
  }
  base = base.replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
  if (section === null) return base + '\n';
  return `${base}\n\n${section}\n`;
}

export function hostsHasSection(current: string, section: string): boolean {
  return current.includes(section);
}

export interface ChromePolicy {
  URLBlocklist: string[];
  URLAllowlist: string[];
}

/** Política de Chrome. Sin punto inicial, Chrome bloquea también subdominios. */
export function toChromePolicy(): ChromePolicy {
  return {
    URLBlocklist: [
      ...BLOCKED_DOMAINS,
      ...BLOCKED_PATHS.map((r) => `${r.host}${r.path}`),
    ],
    URLAllowlist: [
      ...ALLOWED_DOMAINS,
      'linkedin.com/messaging',
      'linkedin.com/in',
      'linkedin.com/mynetwork',
      'linkedin.com/jobs',
      'linkedin.com/search',
      'linkedin.com/company',
    ],
  };
}

/** Política vacía: fuera de horario. */
export function emptyChromePolicy(): ChromePolicy {
  return { URLBlocklist: [], URLAllowlist: [] };
}

/** Apps/navegadores que se cierran durante el horario (bypass del bloqueo de Chrome). */
export const BYPASS_BROWSER_PROCESSES: readonly string[] = [
  'Safari',
  'firefox',
  'Firefox',
  'Arc',
  'Brave Browser',
  'Microsoft Edge',
  'Opera',
  'Orion',
  'Vivaldi',
  'Chromium',
  'DuckDuckGo',
  'Zen Browser',
  'Zen',
  'Tor Browser',
];
