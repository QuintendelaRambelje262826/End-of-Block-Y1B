import { describe, expect, it } from "vitest";
import {
  DEFAULT_ORDERS,
  applyHero,
  currentStep,
  doneCount,
  formatOf,
  isComplete,
  isPrefixFilled,
  parsePickBanOrder,
  swapSides,
  undoLast,
  usedHeroIds,
} from "@/lib/draft";

describe("parsePickBanOrder (brief, section 14)", () => {
  it("builds the 16-step 2-ban order", () => {
    const steps = parsePickBanOrder(DEFAULT_ORDERS["2-ban"]);
    expect(steps).toHaveLength(16);
    expect(steps.filter((s) => s.action === "ban")).toHaveLength(4);
    expect(steps.filter((s) => s.team === 1 && s.action === "pick")).toHaveLength(6);
    expect(steps[0]).toEqual({ step: 1, team: 1, action: "ban" });
    expect(formatOf(steps)).toBe("2-ban");
  });
  it("builds the 18-step 3-ban order of the design", () => {
    const steps = parsePickBanOrder(DEFAULT_ORDERS["3-ban"]);
    expect(steps).toHaveLength(18);
    expect(steps.filter((s) => s.team === 2 && s.action === "ban")).toHaveLength(3);
    // Step 13 is team 2's pick, as in the design.
    expect(steps[12]).toEqual({ step: 13, team: 2, action: "pick" });
    expect(formatOf(steps)).toBe("3-ban");
  });
  it("accepts spaces and capitals, as SLMN.GG text might have", () => {
    expect(parsePickBanOrder(" Ban1, PICK2 ,")).toEqual([
      { step: 1, team: 1, action: "ban" },
      { step: 2, team: 2, action: "pick" },
    ]);
  });
  it("throws on an unknown token", () => {
    expect(() => parsePickBanOrder("ban1,ban3")).toThrow(/ban3/);
  });
});

describe("the draft simulator's moves", () => {
  const empty = parsePickBanOrder(DEFAULT_ORDERS["3-ban"]);

  it("fills the step on the clock", () => {
    const result = applyHero(empty, 13);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.steps[0].heroId).toBe(13);
    expect(currentStep(result.steps)?.step).toBe(2);
    expect(doneCount(result.steps)).toBe(1);
  });

  it("refuses a hero that is already picked or banned", () => {
    const first = applyHero(empty, 13);
    if (!first.ok) throw new Error("setup");
    expect(applyHero(first.steps, 13)).toEqual({ ok: false, reason: "hero_used" });
  });

  it("refuses a hero when the draft is complete", () => {
    let steps = empty;
    for (let id = 1; id <= 18; id++) {
      const r = applyHero(steps, id);
      if (!r.ok) throw new Error("setup");
      steps = r.steps;
    }
    expect(isComplete(steps)).toBe(true);
    expect(currentStep(steps)).toBeUndefined();
    expect(applyHero(steps, 99)).toEqual({ ok: false, reason: "complete" });
  });

  it("undoes the last done step", () => {
    const a = applyHero(empty, 13);
    if (!a.ok) throw new Error("setup");
    const b = applyHero(a.steps, 2);
    if (!b.ok) throw new Error("setup");
    const undone = undoLast(b.steps);
    expect(doneCount(undone)).toBe(1);
    expect(undone[1]).toEqual({ step: 2, team: 2, action: "ban" });
    expect(undoLast(empty)).toEqual(empty);
  });

  it("lists used heroes and swaps sides", () => {
    const a = applyHero(empty, 13);
    if (!a.ok) throw new Error("setup");
    expect([...usedHeroIds(a.steps)]).toEqual([13]);
    expect(swapSides(a.steps)[0]).toEqual({ step: 1, team: 2, action: "ban", heroId: 13 });
  });

  it("checks that done steps come first", () => {
    expect(isPrefixFilled(empty)).toBe(true);
    const gap = empty.map((s) => (s.step === 2 ? { ...s, heroId: 5 } : s));
    expect(isPrefixFilled(gap)).toBe(false);
  });
});
