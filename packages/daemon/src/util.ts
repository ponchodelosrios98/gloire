import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

export function readText(p: string): string | null {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return null;
  }
}

export function readJson<T>(p: string): T | null {
  const t = readText(p);
  if (t === null) return null;
  try {
    return JSON.parse(t) as T;
  } catch {
    return null;
  }
}

/** Escritura atómica (tmp + rename) con modo y dueño opcionales. */
export function writeAtomic(p: string, content: string, opts: { mode?: number; uid?: number; gid?: number } = {}) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, content, { mode: opts.mode ?? 0o644 });
  if (opts.uid !== undefined) fs.chownSync(tmp, opts.uid, opts.gid ?? opts.uid);
  fs.renameSync(tmp, p);
  if (opts.mode !== undefined) fs.chmodSync(p, opts.mode);
}

export function appendLine(p: string, line: string, mode = 0o644) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.appendFileSync(p, line.endsWith('\n') ? line : line + '\n', { mode });
}

export function run(cmd: string, args: string[], timeoutMs = 10_000): { ok: boolean; out: string } {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: timeoutMs });
  return { ok: r.status === 0, out: (r.stdout ?? '') + (r.stderr ?? '') };
}

export function pgrep(name: string): number[] {
  try {
    const out = execFileSync('/usr/bin/pgrep', ['-x', name], { encoding: 'utf8' });
    return out
      .split('\n')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
  } catch {
    return [];
  }
}

export class Logger {
  constructor(private file: string, private maxBytes = 1_000_000) {}
  log(...parts: unknown[]) {
    const line = `[${new Date().toISOString()}] ${parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}`;
    try {
      const st = fs.statSync(this.file);
      if (st.size > this.maxBytes) fs.truncateSync(this.file, 0);
    } catch {
      /* no existe aún */
    }
    try {
      appendLine(this.file, line);
    } catch {
      /* sin permisos: ignoramos */
    }
    // eslint-disable-next-line no-console
    console.log(line);
  }
}

export function randomId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
