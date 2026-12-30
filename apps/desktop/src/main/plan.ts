import fs from 'node:fs';
import { applyPlanAction, rewardToGameEvent, seedPlan, validatePlan, normalizePlan, nextTerritory, PlanError, DEFAULT_PLAN_YEAR, type PlanState, type PlanAction, type PlanDispatchResult } from '@gloire/core';
import { UF } from './services.js';
import * as game from './game.js';

let plan: PlanState = load();

function load(): PlanState {
  try {
    const raw = JSON.parse(fs.readFileSync(UF.plan, 'utf8')) as unknown;
    if (validatePlan(raw)) {
      const plan = normalizePlan(raw);
      // normalization may fill fields older files lack (e.g. campaign colours): write them back once
      if (JSON.stringify(plan) !== JSON.stringify(raw)) persist(plan);
      return plan;
    }
  } catch {
    /* first run or corrupt file */
  }
  // First run: the wall comes with the example plan. Everything on it is editable.
  const seeded = seedPlan(DEFAULT_PLAN_YEAR, new Date());
  persist(seeded);
  return seeded;
}

function persist(p: PlanState) {
  fs.mkdirSync(UF.dir, { recursive: true });
  const tmp = `${UF.plan}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(p));
  fs.renameSync(tmp, UF.plan);
}

export function getPlan(): PlanState {
  return plan;
}

export function dispatch(action: PlanAction): PlanDispatchResult {
  const now = new Date();
  const ctx = { nextTerritoryId: nextTerritory(game.getState())?.territory.id ?? null };
  let r: ReturnType<typeof applyPlanAction>;
  try {
    r = applyPlanAction(plan, action, now, ctx);
  } catch (e) {
    return { ok: false, message: e instanceof PlanError ? e.message : 'Invalid plan action' };
  }
  // Game first, then plan: if we crash in between, a retry re-emits the reward and the game reducer drops the duplicate id.
  const state = game.applyGameEvents(r.rewards.map(rewardToGameEvent));
  plan = r.plan;
  persist(plan);
  return { ok: true, plan, state, rewards: r.rewards };
}

export function exportJson(): string {
  return JSON.stringify(plan, null, 2);
}

/** Validates a file's content and replaces the plan (the reward ledger is merged, never lost). */
export function importJson(text: string): PlanDispatchResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, message: 'That file is not valid JSON' };
  }
  if (!validatePlan(raw)) return { ok: false, message: 'That file is not a GLOIRE plan' };
  return dispatch({ type: 'plan.replace', plan: raw });
}
