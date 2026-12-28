import { describe, expect, it } from "vitest";
import { dataset, matchesLite } from "@/lib/data";
import { emptyDraft } from "@/lib/draft";
import { averageRank, currentMapOf, findOpenMatch, formLabel, headToHead, resolveOpenMatch, upcomingMatch } from "@/lib/teams";

const matches = matchesLite();

describe("the open match", () => {
  const semifinal = upcomingMatch(matches)!;
  it("is the semifinal of the sample, with 12 steps of map 1 drafted", () => {
    expect(semifinal.id).toBe("sample-shift-67-semifinal");
    expect(semifinal.currentMap?.steps.filter((s) => s.heroId !== undefined)).toHaveLength(12);
  });
  it("is found whichever way round the teams are given", () => {
    expect(findOpenMatch(matches, "velvet-syndicate", "brass-lanterns")).toEqual({ match: semifinal, flipped: true });
  });
});

describe("resolveOpenMatch", () => {
  const semi = { id: "semi", start: "2026-12-18T20:00:00.000Z", bestOf: 3 as const, score: [0, 0] as [number, number], team1Id: "a", team2Id: "b" };
  const final = { ...semi, id: "final", start: "2026-12-25T20:00:00.000Z", bestOf: 5 as const };
  it("keeps the page's own match while the pair is its two teams", () => {
    expect(resolveOpenMatch([semi, final], { a: "a", b: "b" }, "final")).toEqual({ match: final, flipped: false });
  });
  it("falls back to the earliest open match otherwise", () => {
    expect(resolveOpenMatch([semi, final], { a: "a", b: "b" }, undefined)?.match.id).toBe("semi");
    expect(resolveOpenMatch([semi, final], { a: "b", b: "a" }, "final")).toEqual({ match: semi, flipped: true });
    expect(resolveOpenMatch([{ ...final, score: [3, 1] as [number, number] }, semi], { a: "a", b: "b" }, "final")?.match.id).toBe("semi");
  });
});

describe("currentMapOf", () => {
  const base = { bestOf: 3 as const, score: [0, 0] as [number, number] };
  const drafted = emptyDraft("2-ban").map((s, i) => ({ ...s, heroId: i + 1 }));
  it("is the first map without a winner", () => {
    expect(currentMapOf({ ...base, maps: [{ mapNumber: 1, format: "2-ban", steps: drafted }] })?.mapNumber).toBe(1);
  });
  it("moves to the next map between maps, with an empty draft in the same format", () => {
    const current = currentMapOf({ ...base, score: [1, 0], maps: [{ mapNumber: 1, format: "2-ban", steps: drafted, winner: 1 }] });
    expect(current).toEqual({ mapNumber: 2, format: "2-ban", steps: emptyDraft("2-ban") });
  });
  it("starts at map 1 without map data, and is undefined for a finished match", () => {
    expect(currentMapOf({ ...base, maps: [] })).toMatchObject({ mapNumber: 1, format: "3-ban" });
    expect(currentMapOf({ ...base, score: [2, 1], maps: [] })).toBeUndefined();
  });
});

describe("two teams compared", () => {
  it("counts matches and maps between them, newest first", () => {
    const h = headToHead(matches, "brass-lanterns", "velvet-syndicate");
    expect([h.matches, h.maps]).toEqual([
      [3, 1],
      [7, 4],
    ]);
    expect(h.meetings.map((m) => m.shift)).toEqual(["Shift #63", "Shift #59", "Shift #54", "Shift #48"]);
  });
  it("averages the ranks of the players who have one", () => {
    expect(averageRank(dataset.players.filter((p) => p.teamId === "velvet-syndicate"))).toEqual({ tier: 8, subrank: 6 });
    expect(averageRank([{}])).toBeUndefined();
  });
  it("reads the form out in words", () => {
    expect(formLabel(["W", "W", "L", "W", "W"])).toBe("Win, win, loss, win, win");
  });
});
