import { describe, it, expect } from 'vitest';
import { initialState, applyEvent, applyEvents, checkStreak, completeBattle, conquerTerritory, nextTerritory, type GameEvent } from '../src/events.js';
import { GLOIRE, rankFor, battleReward, territoryCost } from '../src/points.js';
import { TERRITORIES } from '../src/data/territories.js';

let n = 0;
const ev = (type: string, dayStr: string, hour: number, extra: Record<string, unknown> = {}): GameEvent =>
  ({ id: `e${n++}`, ts: new Date(`${dayStr}T${String(hour).padStart(2, '0')}:00:00`).toISOString(), type, ...extra }) as GameEvent;

describe('reducer', () => {
  it('suma horas limpias y resta intentos, sin bajar de cero', () => {
    let s = initialState();
    s = applyEvent(s, ev('clean_hour', '2026-12-21', 9));
    expect(s.gloire).toBe(GLOIRE.CLEAN_HOUR);
    s = applyEvent(s, ev('attempt', '2026-12-21', 10, { url: 'https://instagram.com' }));
    expect(s.gloire).toBe(0);
    expect(s.days['2026-12-21']?.attempts).toBe(1);
    expect(s.totalEarned).toBe(10);
  });
  it('es idempotente por id', () => {
    const e = ev('clean_hour', '2026-12-21', 9);
    const s = applyEvent(applyEvent(initialState(), e), e);
    expect(s.gloire).toBe(10);
  });
  it('un día con 4 horas limpias califica y arranca el streak', () => {
    let s = initialState();
    for (let h = 9; h < 13; h++) s = applyEvent(s, ev('clean_hour', '2026-12-21', h));
    expect(s.streak).toBe(1);
    expect(s.lastQualifiedDay).toBe('2026-12-21');
  });
  it('3 intentos rompen la calificación del día', () => {
    let s = initialState();
    for (let h = 9; h < 13; h++) s = applyEvent(s, ev('clean_hour', '2026-12-21', h));
    expect(s.streak).toBe(1);
    let s2 = initialState();
    for (let i = 0; i < 3; i++) s2 = applyEvent(s2, ev('attempt', '2026-12-21', 8, { url: 'x' }));
    for (let h = 9; h < 13; h++) s2 = applyEvent(s2, ev('clean_hour', '2026-12-21', h));
    expect(s2.streak).toBe(0);
  });
  it('días consecutivos suman streak y a los 7 cae un armisticio', () => {
    let s = initialState();
    for (let d = 1; d <= 7; d++) {
      const key = `2026-12-0${d}`;
      s = applyEvent(s, ev('battle_done', key, 10, { minutes: 25, reward: 50 }));
    }
    expect(s.streak).toBe(7);
    expect(s.armistices).toBe(1);
    expect(s.log.some((e) => e.type === 'armistice_earned')).toBe(true);
  });
  it('un hueco de un día se salva con armisticio', () => {
    let s = initialState();
    s = { ...s, armistices: 1 };
    s = applyEvent(s, ev('battle_done', '2026-12-01', 10, { minutes: 25, reward: 50 }));
    s = applyEvent(s, ev('battle_done', '2026-12-03', 10, { minutes: 25, reward: 50 }));
    expect(s.streak).toBe(2);
    expect(s.armistices).toBe(0);
  });
  it('un hueco de un día sin armisticio reinicia el streak', () => {
    let s = initialState();
    s = applyEvent(s, ev('battle_done', '2026-12-01', 10, { minutes: 25, reward: 50 }));
    s = applyEvent(s, ev('battle_done', '2026-12-03', 10, { minutes: 25, reward: 50 }));
    expect(s.streak).toBe(1);
    expect(s.log.some((e) => e.type === 'streak_lost')).toBe(true);
  });
  it('checkStreak detecta pérdida al abrir la app', () => {
    let s = initialState();
    s = applyEvent(s, ev('battle_done', '2026-12-01', 10, { minutes: 25, reward: 50 }));
    expect(checkStreak(s, new Date('2026-12-02T09:00:00')).streak).toBe(1);
    expect(checkStreak(s, new Date('2026-12-03T09:00:00')).streak).toBe(0);
    const saved = checkStreak({ ...s, armistices: 1 }, new Date('2026-12-03T09:00:00'));
    expect(saved.streak).toBe(1);
    expect(saved.lastQualifiedDay).toBe('2026-12-02');
  });
  it('applyEvents ordena por fecha', () => {
    const a = ev('clean_hour', '2026-12-21', 9);
    const b = ev('attempt', '2026-12-21', 8, { url: 'x' });
    const s = applyEvents(initialState(), [a, b]);
    expect(s.log[0]?.type).toBe('attempt');
  });
});

describe('batallas y territorios', () => {
  it('completar batalla da gloire con multiplicador y puede dar mariscal (pity)', () => {
    let s = { ...initialState(), streak: 5, battlesSinceDrop: 4 };
    const r = completeBattle(s, 25, new Date('2026-12-21T10:00:00'), () => 0.99);
    expect(r.reward).toBe(battleReward(25, 5));
    expect(r.reward).toBe(75);
    expect(r.marshalId).not.toBeNull();
    expect(r.state.marshals.length).toBe(1);
    expect(r.state.battlesSinceDrop).toBe(0);
    const r2 = completeBattle(r.state, 25, new Date('2026-12-21T11:00:00'), () => 0.99);
    expect(r2.marshalId).toBeNull();
    expect(r2.state.battlesSinceDrop).toBe(1);
  });
  it('conquista en orden histórico y cobra', () => {
    let s = { ...initialState(), gloire: 1000 };
    const first = nextTerritory(s)!;
    expect(first.territory.id).toBe('corse');
    expect(first.cost).toBe(100);
    expect(() => conquerTerritory(s, 'moscou', new Date())).toThrow();
    s = conquerTerritory(s, 'corse', new Date());
    expect(s.gloire).toBe(900);
    expect(nextTerritory(s)!.territory.id).toBe(TERRITORIES[1]!.id);
    expect(nextTerritory(s)!.cost).toBe(territoryCost(1));
  });
  it('los territorios pagan tributo por hora limpia', () => {
    let s = { ...initialState(), territories: ['corse', 'provence', 'ile-de-france'] };
    s = applyEvent(s, ev('clean_hour', '2026-12-21', 9));
    expect(s.gloire).toBe(13);
  });
  it('hay 32 territorios en dos reinos y el costo estelar es lineal', () => {
    expect(TERRITORIES.length).toBe(32);
    expect(TERRITORIES.filter((t) => t.realm === 'stars').length).toBe(8);
    expect(territoryCost(23)).toBeGreaterThan(territoryCost(22));
    expect(territoryCost(24)).toBe(20000);
    expect(territoryCost(25)).toBe(24000);
  });
  it('rangos', () => {
    expect(rankFor(0).id).toBe('caporal');
    expect(rankFor(650).id).toBe('capitaine');
    expect(rankFor(99999).id).toBe('empereur');
  });
});
