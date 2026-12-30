/**
 * FilterController — the watcher owns the dopamine filter on the display.
 *
 * Every tick: desired = manual switch || penalty running. When it changes we snapshot the user's own
 * Color Filters once (filter.previous.json), drive `gloire-filter`, and restore the snapshot when
 * turning off. While on, we re-apply every 30 s if the user flipped Color Filters off by hand.
 * On SIGTERM/exit we restore, so a reinstall or uninstall never strands a gray screen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  desiredFilter,
  normalizeFilterPrefs,
  normalizeFilterState,
  parseDisplayFilterRaw,
  penaltyActive,
  restoreArgs,
  withAttemptPenalty,
  blankFilterState,
  type DisplayFilterRaw,
  type FilterKind,
  type FilterPrefs,
  type FilterState,
} from '@gloire/core';

export interface FilterControllerOptions {
  helperBin: string;
  prefsFile: string;
  stateFile: string;
  previousFile: string;
  /** false = never touch the real display (dev dry runs) */
  real: boolean;
  log(msg: string): void;
}

const RECHECK_MS = 30_000;
/** Color Tint type id and grayscale type id as macOS 26 reports them (see packages/filter/src/filter.c). */
const TYPE_GRAYSCALE = 1;
const TYPE_SINGLE_COLOR = 16;

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
  } catch {
    return null;
  }
}

function writeJsonAtomic(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}

export class FilterController {
  private state: FilterState;
  private lastWritten = '';
  private lastRecheck = 0;
  private missingLogged = false;
  private done = false;

  constructor(private readonly o: FilterControllerOptions) {
    this.state = normalizeFilterState(readJson(o.stateFile));
    // Whatever the state file claims, the display is only ours while a snapshot exists.
    if (!fs.existsSync(o.previousFile) && this.state.applied) this.state = { ...this.state, applied: null };
    this.state.helper = o.real ? (fs.existsSync(o.helperBin) ? 'ok' : 'missing') : 'simulated';
    this.state.lastError = undefined;
  }

  get current(): FilterState {
    return this.state;
  }

  prefs(): FilterPrefs {
    return normalizeFilterPrefs(readJson(this.o.prefsFile));
  }

  /** Called from the watcher loop every tick. Never throws. */
  tick(now: Date): void {
    if (this.done) return;
    try {
      const prefs = this.prefs();
      const desired = desiredFilter(prefs, this.state, now);
      if (desired !== this.state.applied) {
        this.apply(desired, now);
      } else if (desired && now.getTime() - this.lastRecheck > RECHECK_MS) {
        this.lastRecheck = now.getTime();
        this.recheck(desired, now);
      }
      if (!penaltyActive(this.state, now) && this.state.penaltyUntil) this.state = { ...this.state, penaltyUntil: null };
      this.persist(now);
    } catch (e) {
      this.o.log(`filter: ${String(e).slice(0, 200)}`);
    }
  }

  /** A blocked attempt was recorded: punish for PENALTY_MINUTES, then reconcile right away. */
  penalty(now: Date): void {
    if (this.done) return;
    const before = this.state.penaltyUntil;
    this.state = withAttemptPenalty(this.state, now);
    if (this.state.penaltyUntil !== before) this.o.log(`filter: penalty until ${this.state.penaltyUntil}`);
    this.tick(now);
  }

  /** Restore the user's own Color Filters if we own the display. Idempotent, synchronous (runs from signal handlers). */
  shutdown(): void {
    if (this.done) return;
    this.done = true;
    try {
      if (this.state.applied || fs.existsSync(this.o.previousFile)) {
        const ok = this.restore();
        if (ok) this.state = { ...this.state, applied: null };
        this.o.log(`filter: restored on shutdown (${ok ? 'ok' : 'failed'})`);
      }
      this.persist(new Date(), true);
    } catch (e) {
      this.o.log(`filter: shutdown ${String(e).slice(0, 200)}`);
    }
  }

  // ---------- internals ----------

  private apply(desired: FilterKind | null, now: Date) {
    if (!this.o.real) {
      this.state = { ...this.state, applied: desired, helper: 'simulated', lastError: undefined };
      this.o.log(`filter: ${desired ?? 'off'} (simulated)`);
      return;
    }
    if (!fs.existsSync(this.o.helperBin)) {
      this.state = { ...this.state, helper: 'missing' };
      if (!this.missingLogged) {
        this.missingLogged = true;
        this.o.log(`filter: helper missing at ${this.o.helperBin} — reinstall from Settings`);
      }
      return;
    }
    this.missingLogged = false;
    if (desired) {
      // Snapshot the user's own prefs exactly once, before our first write.
      if (!fs.existsSync(this.o.previousFile)) {
        const snap = this.status();
        if (!snap) return; // error recorded by status()
        writeJsonAtomic(this.o.previousFile, snap);
      }
      const r = this.run(['set', desired]);
      if (!r.ok) return;
      this.state = { ...this.state, applied: desired, helper: 'ok', lastError: undefined };
      this.lastRecheck = now.getTime();
      this.o.log(`filter: ${desired} on`);
    } else {
      if (!this.restore()) return;
      this.state = { ...this.state, applied: null, helper: 'ok', lastError: undefined };
      this.o.log('filter: off, user prefs restored');
    }
  }

  /** The user (or System Settings) turned it off under us: put it back, keep the original snapshot. */
  private recheck(desired: FilterKind, _now: Date) {
    const cur = this.status();
    if (!cur) return;
    const wantType = desired === 'gray' ? TYPE_GRAYSCALE : TYPE_SINGLE_COLOR;
    const grayOk = desired !== 'gray' || cur.grayscale !== false;
    if (cur.enabled && cur.type === wantType && grayOk) return;
    const r = this.run(['set', desired]);
    if (!r.ok) return;
    this.state = { ...this.state, reapplies: this.state.reapplies + 1, lastError: undefined };
    this.o.log(`filter re-applied (${desired})`);
  }

  private restore(): boolean {
    const snap = parseDisplayFilterRaw(readJson(this.o.previousFile));
    if (!snap) {
      // No snapshot: nothing of ours is on the display; make sure at least the filter is off.
      if (fs.existsSync(this.o.previousFile)) fs.unlinkSync(this.o.previousFile);
      return this.state.applied ? this.run(['set', 'off']).ok : true;
    }
    const r = this.run(restoreArgs(snap));
    if (!r.ok) return false;
    fs.unlinkSync(this.o.previousFile);
    return true;
  }

  private status(): DisplayFilterRaw | null {
    const r = this.run(['status']);
    if (!r.ok) return null;
    try {
      const raw = parseDisplayFilterRaw(JSON.parse(r.out));
      if (!raw) throw new Error('bad status json');
      return raw;
    } catch (e) {
      this.state = { ...this.state, helper: 'error', lastError: String(e).slice(0, 120) };
      return null;
    }
  }

  private run(args: string[]): { ok: boolean; out: string } {
    const r = spawnSync(this.o.helperBin, args, { encoding: 'utf8', timeout: 5_000 });
    if (r.error || r.status !== 0) {
      const msg = r.error ? String(r.error) : `exit ${r.status}: ${(r.stderr || r.stdout || '').trim()}`;
      this.state = { ...this.state, helper: 'error', lastError: msg.slice(0, 160) };
      this.o.log(`filter: gloire-filter ${args.join(' ')} failed — ${msg.slice(0, 160)}`);
      return { ok: false, out: '' };
    }
    return { ok: true, out: (r.stdout || '').trim() };
  }

  private persist(now: Date, force = false) {
    const body = { ...this.state, updatedAt: this.state.updatedAt };
    const key = JSON.stringify({ ...body, updatedAt: undefined });
    if (!force && key === this.lastWritten) return;
    this.lastWritten = key;
    this.state = { ...this.state, updatedAt: now.toISOString() };
    writeJsonAtomic(this.o.stateFile, this.state);
  }
}

export { blankFilterState };
