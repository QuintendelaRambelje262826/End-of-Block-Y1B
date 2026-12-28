/**
 * The draft order and the moves you can make in a draft. Pure functions, unit tested. A recorded draft has its own
 * steps in the data. An empty one gets the steps of the orders below.
 */

export type Side = 1 | 2;
export type DraftAction = "ban" | "pick";
export type DraftFormat = "2-ban" | "3-ban";

export type DraftStep = {
  step: number;
  team: Side;
  action: DraftAction;
  /** Deadlock API hero id; missing while the step is not done. */
  heroId?: number;
};

/** The two draft orders of DLNS. Every recorded draft follows one of them, with either team starting. */
export const DEFAULT_ORDERS: Record<DraftFormat, string> = {
  "2-ban": "ban1,ban2,pick1,pick2,pick2,pick1,pick1,pick2,ban2,ban1,pick2,pick1,pick1,pick2,pick2,pick1",
  "3-ban": "ban1,ban2,ban1,ban2,pick1,pick2,pick2,pick1,pick1,pick2,ban2,ban1,pick2,pick1,pick1,pick2,pick2,pick1",
};

const TOKEN = /^(ban|pick)([12])$/;

/** Turns "ban1,ban2,pick1,..." into numbered, empty draft steps. Throws on an unknown token. */
export function parsePickBanOrder(order: string): DraftStep[] {
  const tokens = order
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0);
  return tokens.map((token, i) => {
    const match = TOKEN.exec(token);
    if (!match) throw new Error(`Unknown draft token "${token}" at position ${i + 1}`);
    return { step: i + 1, action: match[1] as DraftAction, team: Number(match[2]) as Side };
  });
}

/** All steps of a draft that has not started. */
export function emptyDraft(format: DraftFormat): DraftStep[] {
  return parsePickBanOrder(DEFAULT_ORDERS[format]);
}

/** 2-ban drafts have 16 steps, 3-ban drafts 18. */
export function formatOf(steps: readonly DraftStep[]): DraftFormat {
  const bans = steps.filter((s) => s.action === "ban").length;
  return bans >= 6 ? "3-ban" : "2-ban";
}

export function otherSide(side: Side): Side {
  return side === 1 ? 2 : 1;
}

/** The first step without a hero: the step on the clock. Undefined when the draft is complete. */
export function currentStep(steps: readonly DraftStep[]): DraftStep | undefined {
  return steps.find((s) => s.heroId === undefined);
}

export function doneCount(steps: readonly DraftStep[]): number {
  return steps.filter((s) => s.heroId !== undefined).length;
}

export function isComplete(steps: readonly DraftStep[]): boolean {
  return steps.length > 0 && steps.every((s) => s.heroId !== undefined);
}

/** "draft not started", "draft in progress" or "draft complete" */
export function draftState(steps: readonly DraftStep[]): string {
  if (doneCount(steps) === 0) return "draft not started";
  return isComplete(steps) ? "draft complete" : "draft in progress";
}

/** Every hero picked or banned in this map. A hero can only appear once per map. */
export function usedHeroIds(steps: readonly DraftStep[]): Set<number> {
  return new Set(steps.flatMap((s) => (s.heroId === undefined ? [] : [s.heroId])));
}

export type ApplyResult = { ok: true; steps: DraftStep[] } | { ok: false; reason: "complete" | "hero_used" };

/** Fills the step on the clock with a hero. Refuses a hero that is already picked or banned. */
export function applyHero(steps: readonly DraftStep[], heroId: number): ApplyResult {
  const current = currentStep(steps);
  if (!current) return { ok: false, reason: "complete" };
  if (usedHeroIds(steps).has(heroId)) return { ok: false, reason: "hero_used" };
  return { ok: true, steps: steps.map((s) => (s.step === current.step ? { ...s, heroId } : s)) };
}

/** Clears the last done step. */
export function undoLast(steps: readonly DraftStep[]): DraftStep[] {
  const done = steps.filter((s) => s.heroId !== undefined);
  const last = done[done.length - 1];
  if (!last) return [...steps];
  return steps.map((s) => (s.step === last.step ? { step: s.step, team: s.team, action: s.action } : s));
}

/** The same draft seen from the other side: team 1 becomes team 2. Used when the teams are swapped. */
export function swapSides(steps: readonly DraftStep[]): DraftStep[] {
  return steps.map((s) => ({ ...s, team: otherSide(s.team) }));
}

/** Done steps must come first: a draft never skips a step. */
export function isPrefixFilled(steps: readonly DraftStep[]): boolean {
  let seenEmpty = false;
  for (const s of steps) {
    if (s.heroId === undefined) seenEmpty = true;
    else if (seenEmpty) return false;
  }
  return true;
}
