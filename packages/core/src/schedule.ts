/**
 * Horario de bloqueo. Regla clave: apretar aplica al instante, aflojar aplica a medianoche.
 */

export interface Schedule {
  /** "HH:MM" inicio del bloqueo */
  start: string;
  /** "HH:MM" fin del bloqueo. Si end <= start, cruza medianoche. */
  end: string;
  /** Días de la semana activos: 0=domingo … 6=sábado */
  days: number[];
}

export const DEFAULT_SCHEDULE: Schedule = {
  start: '08:00',
  end: '20:00',
  days: [0, 1, 2, 3, 4, 5, 6],
};

export interface AcceptedSchedule {
  current: Schedule;
  /** Cambio más laxo esperando a medianoche. */
  pending?: { schedule: Schedule; effectiveFrom: string };
}

export function parseHHMM(s: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) throw new Error(`Invalid time: ${s}`);
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h < 0 || h > 24 || mi < 0 || mi > 59) throw new Error(`Invalid time: ${s}`);
  return Math.min(h * 60 + mi, 1440);
}

export function validateSchedule(s: Schedule): string | null {
  try {
    parseHHMM(s.start);
    parseHHMM(s.end);
  } catch (e) {
    return (e as Error).message;
  }
  if (!Array.isArray(s.days) || s.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
    return 'Invalid days';
  }
  if (s.days.length === 0) return 'Pick at least one day';
  if (parseHHMM(s.start) === parseHHMM(s.end)) return 'Start and end cannot be equal';
  return null;
}

/**
 * Mapa de minutos bloqueados en la semana: índice = day*1440 + minuto.
 * El bloqueo nocturno se atribuye al día en que empieza.
 */
export function weekMask(s: Schedule): Uint8Array {
  const mask = new Uint8Array(7 * 1440);
  const start = parseHHMM(s.start);
  const end = parseHHMM(s.end);
  for (const day of s.days) {
    if (end > start) {
      for (let m = start; m < end; m++) mask[day * 1440 + m] = 1;
    } else {
      for (let m = start; m < 1440; m++) mask[day * 1440 + m] = 1;
      const next = (day + 1) % 7;
      for (let m = 0; m < end; m++) mask[next * 1440 + m] = 1;
    }
  }
  return mask;
}

export function isBlockedAt(s: Schedule, date: Date): boolean {
  const mask = weekMask(s);
  const idx = date.getDay() * 1440 + date.getHours() * 60 + date.getMinutes();
  return mask[idx] === 1;
}

/** `proposed` es igual o más estricto que `current` (bloquea todo lo que current bloquea). */
export function isTighterOrEqual(proposed: Schedule, current: Schedule): boolean {
  const a = weekMask(proposed);
  const b = weekMask(current);
  for (let i = 0; i < b.length; i++) {
    if (b[i] === 1 && a[i] !== 1) return false;
  }
  return true;
}

export function nextMidnight(now: Date): Date {
  const d = new Date(now);
  d.setHours(24, 0, 0, 0);
  return d;
}

export function sameSchedule(a: Schedule, b: Schedule): boolean {
  return (
    parseHHMM(a.start) === parseHHMM(b.start) &&
    parseHHMM(a.end) === parseHHMM(b.end) &&
    [...a.days].sort().join(',') === [...b.days].sort().join(',')
  );
}

/** Aplica la regla: apretar = inmediato; aflojar = pendiente hasta medianoche. */
export function acceptScheduleChange(
  accepted: AcceptedSchedule,
  proposed: Schedule,
  now: Date,
): AcceptedSchedule {
  const err = validateSchedule(proposed);
  if (err) throw new Error(err);
  if (isTighterOrEqual(proposed, accepted.current)) {
    return { current: proposed };
  }
  return {
    current: accepted.current,
    pending: { schedule: proposed, effectiveFrom: nextMidnight(now).toISOString() },
  };
}

/** Promueve el pending si ya llegó su hora. */
export function resolveSchedule(accepted: AcceptedSchedule, now: Date): AcceptedSchedule {
  if (accepted.pending && new Date(accepted.pending.effectiveFrom).getTime() <= now.getTime()) {
    return { current: accepted.pending.schedule };
  }
  return accepted;
}

/** Minutos hasta que cambie el estado bloqueado/libre (para el HUD). */
export function minutesUntilChange(s: Schedule, now: Date): number {
  const mask = weekMask(s);
  const startIdx = now.getDay() * 1440 + now.getHours() * 60 + now.getMinutes();
  const state = mask[startIdx];
  for (let k = 1; k <= mask.length; k++) {
    if (mask[(startIdx + k) % mask.length] !== state) return k;
  }
  return Infinity;
}
