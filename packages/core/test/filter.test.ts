import { describe, it, expect } from 'vitest';
import { desiredFilter, withAttemptPenalty, penaltyActive, penaltyMinutesLeft, normalizeFilterPrefs, normalizeFilterState, restoreArgs, parseDisplayFilterRaw, blankFilterState, PENALTY_MINUTES } from '../src/filter.js';

const now = new Date('2027-03-10T10:00:00.000Z');
const prefs = (manual: boolean, filter: 'gray' | 'red' = 'gray') => ({ filter, manual, updatedAt: now.toISOString() });

describe('dopamine filter', () => {
  it('is off by default and on when turned on by hand', () => {
    const state = blankFilterState(now);
    expect(desiredFilter(prefs(false), state, now)).toBeNull();
    expect(desiredFilter(prefs(true), state, now)).toBe('gray');
    expect(desiredFilter(prefs(true, 'red'), state, now)).toBe('red');
  });

  it('a blocked attempt forces the chosen filter for 15 minutes even with the switch off', () => {
    const state = withAttemptPenalty(blankFilterState(now), now);
    expect(state.penaltyUntil).toBe(new Date(now.getTime() + PENALTY_MINUTES * 60_000).toISOString());
    expect(penaltyActive(state, now)).toBe(true);
    expect(desiredFilter(prefs(false, 'red'), state, now)).toBe('red');
    expect(penaltyMinutesLeft(state, now)).toBe(15);
    expect(penaltyMinutesLeft(state, new Date(now.getTime() + 14 * 60_000 + 1))).toBe(1);
  });

  it('penalties extend to the latest attempt, they do not stack', () => {
    const first = withAttemptPenalty(blankFilterState(now), now);
    const later = new Date(now.getTime() + 5 * 60_000);
    const second = withAttemptPenalty(first, later);
    expect(second.penaltyUntil).toBe(new Date(later.getTime() + PENALTY_MINUTES * 60_000).toISOString());
    // an older attempt never shortens a longer running penalty
    const earlier = withAttemptPenalty(second, now);
    expect(earlier.penaltyUntil).toBe(second.penaltyUntil);
  });

  it('expires exactly at the boundary', () => {
    const state = withAttemptPenalty(blankFilterState(now), now);
    const end = new Date(Date.parse(state.penaltyUntil as string));
    expect(penaltyActive(state, new Date(end.getTime() - 1))).toBe(true);
    expect(penaltyActive(state, end)).toBe(false);
    expect(desiredFilter(prefs(false), state, end)).toBeNull();
    expect(penaltyMinutesLeft(state, end)).toBe(0);
  });

  it('normalizes garbage prefs and state', () => {
    expect(normalizeFilterPrefs(null)).toEqual({ filter: 'gray', manual: false, updatedAt: new Date(0).toISOString() });
    expect(normalizeFilterPrefs({ filter: 'blue', manual: 'yes', updatedAt: 'nope' })).toMatchObject({ filter: 'gray', manual: false });
    expect(normalizeFilterPrefs({ filter: 'red', manual: true, updatedAt: now.toISOString() })).toEqual(prefs(true, 'red'));
    const st = normalizeFilterState({ applied: 'red', penaltyUntil: 'garbage', helper: 'weird', reapplies: 'x' }, now);
    expect(st).toMatchObject({ applied: 'red', penaltyUntil: null, helper: 'ok', reapplies: 0 });
  });

  it('round-trips a snapshot into restore arguments', () => {
    expect(parseDisplayFilterRaw({ enabled: 1 })).toBeNull();
    const raw = parseDisplayFilterRaw({ enabled: false, type: 1, hue: 1, intensity: 0.4, grayscale: false });
    expect(raw).not.toBeNull();
    expect(restoreArgs(raw!)).toEqual(['restore', '0', '1', '1.0000', '0.4000', '0']);
    expect(restoreArgs({ enabled: true, type: 16, hue: 0, intensity: 0.9 })).toEqual(['restore', '1', '16', '0.0000', '0.9000']);
  });
});
