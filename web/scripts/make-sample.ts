/**
 * Writes the sample data in data/sample/: a fictional DLNS season of 12 teams with every map drafted, and a
 * sample model export whose track record is computed from its own test-set predictions, so the numbers on
 * every page agree with each other. Seeded: every run writes the same files.
 *
 *   pnpm make-sample
 *
 * It keeps the fixed points of the chosen design: the Brass Lanterns vs Velvet Syndicate semifinal with its
 * 12-step draft and map 1 prediction, their four earlier meetings with the same scores, and both rosters.
 * Everything else is fiction, labelled as sample data on every page. Real data comes from pnpm import-data.
 */
import { writeFileSync } from "node:fs";
import heroesFile from "../data/heroes.fallback.json";
import { DEFAULT_ORDERS, parsePickBanOrder, type DraftFormat, type DraftStep } from "../lib/draft";
import { ExportSchema, buildDataset } from "../lib/importer";
import { ModelExportSchema, type Match, type ModelExport, type Player, type Team } from "../lib/schemas";

// Seeded randomness (mulberry32), so the sample never changes between runs.
let state = 20261218;
function rand(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function normal(): number {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const logit = (p: number) => Math.log(p / (1 - p));
const clamp = (p: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, p));
const round3 = (p: number) => Math.round(p * 1000) / 1000;
function pick<T>(items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)];
}
function pickWeighted<T>(items: readonly T[], weight: (t: T) => number): T {
  let r = rand() * items.reduce((sum, t) => sum + weight(t), 0);
  for (const t of items) {
    r -= weight(t);
    if (r <= 0) return t;
  }
  return items[items.length - 1];
}
function shuffle<T>(list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const HEROES = heroesFile.heroes.map((h) => h.id);

type Spec = { team: Team; strength: number; comfort: Record<number, number> };

// Hidden strengths decide results; comfort heroes are what a team likes to pick, by weight. The two semifinal
// teams' pools hold the heroes their semifinal draft picks and bans, so that draft reads like their season.
const TEAMS: { id: string; name: string; code: string; division: "EU" | "NA"; strength: number; comfort?: Record<number, number> }[] = [
  { id: "brass-lanterns", name: "Brass Lanterns", code: "BRL", division: "EU", strength: 1660, comfort: { 1: 9, 11: 7, 8: 6, 65: 5, 2: 4, 10: 3, 6: 3, 12: 2, 31: 2 } },
  { id: "velvet-syndicate", name: "Velvet Syndicate", code: "VLV", division: "EU", strength: 1605, comfort: { 25: 9, 20: 7, 4: 6, 81: 5, 13: 4, 77: 3, 27: 3, 15: 2, 58: 2 } },
  { id: "midnight-ferry", name: "Midnight Ferry", code: "MDF", division: "EU", strength: 1585 },
  { id: "copper-moths", name: "Copper Moths", code: "CPM", division: "EU", strength: 1545 },
  { id: "static-orchard", name: "Static Orchard", code: "STO", division: "EU", strength: 1505 },
  { id: "hollow-pines", name: "Hollow Pines", code: "HLP", division: "EU", strength: 1475 },
  { id: "signal-choir", name: "Signal Choir", code: "SGC", division: "EU", strength: 1445 },
  { id: "iron-gondola", name: "Iron Gondola", code: "IRG", division: "EU", strength: 1410 },
  { id: "coastline-radio", name: "Coastline Radio", code: "CLR", division: "NA", strength: 1585 },
  { id: "neon-prairie", name: "Neon Prairie", code: "NPR", division: "NA", strength: 1535 },
  { id: "desert-relay", name: "Desert Relay", code: "DSR", division: "NA", strength: 1480 },
  { id: "harbor-ghosts", name: "Harbor Ghosts", code: "HBG", division: "NA", strength: 1430 },
];

const POOL_WEIGHTS = [9, 7, 6, 5, 4, 3, 3, 2, 2];
const specs = new Map<string, Spec>(
  TEAMS.map((t) => {
    let comfort = t.comfort;
    if (!comfort) {
      const pool = shuffle(HEROES).slice(0, POOL_WEIGHTS.length);
      comfort = Object.fromEntries(pool.map((h, i) => [h, POOL_WEIGHTS[i]]));
    }
    return [t.id, { team: { id: t.id, name: t.name, code: t.code, division: t.division }, strength: t.strength, comfort }];
  }),
);
const spec = (id: string) => specs.get(id)!;

// The design's rosters stay; the other teams get fictional handles, ranked roughly by strength.
const FIXED_PLAYERS: Player[] = [
  { name: "Lamplight", teamId: "brass-lanterns", rank: { tier: 11, subrank: 2 } },
  { name: "Kestrel", teamId: "brass-lanterns", rank: { tier: 10, subrank: 3 } },
  { name: "Morrow", teamId: "brass-lanterns", rank: { tier: 9, subrank: 5 } },
  { name: "Brassbound", teamId: "brass-lanterns", rank: { tier: 9, subrank: 2 } },
  { name: "Fennick", teamId: "brass-lanterns", rank: { tier: 9, subrank: 1 } },
  { name: "Oddjob", teamId: "brass-lanterns", rank: { tier: 8, subrank: 6 } },
  { name: "Velour", teamId: "velvet-syndicate", rank: { tier: 10, subrank: 1 } },
  { name: "Nightjar", teamId: "velvet-syndicate", rank: { tier: 9, subrank: 3 } },
  { name: "Sable", teamId: "velvet-syndicate", rank: { tier: 8, subrank: 6 } },
  { name: "Quill", teamId: "velvet-syndicate", rank: { tier: 8, subrank: 4 } },
  { name: "Thistle", teamId: "velvet-syndicate", rank: { tier: 8, subrank: 2 } },
  { name: "Marlowe", teamId: "velvet-syndicate", rank: { tier: 7, subrank: 6 } },
];
const HANDLES = [
  "Quarry", "Lumen", "Wicker", "Tallow", "Cinder", "Marrow", "Juniper", "Flint", "Halyard", "Peregrine",
  "Sorrel", "Bramble", "Gannet", "Larkspur", "Thimble", "Rook", "Saffron", "Tundra", "Wren", "Basalt",
  "Cobble", "Drift", "Fable", "Garnet", "Heron", "Indigo", "Jasper", "Kettle", "Linden", "Mortar",
  "Nettle", "Onyx", "Pumice", "Rivet", "Slate", "Tinder", "Umber", "Vesper", "Willow", "Yarrow",
  "Zephyr", "Acorn", "Bellows", "Caraway", "Dovetail", "Eddy", "Foxglove", "Gimlet", "Hawser", "Ingot",
  "Jetsam", "Kiln", "Lattice", "Mica", "Nimbus", "Ochre", "Pewter", "Russet", "Spindle", "Trowel",
];
const players: Player[] = [...FIXED_PLAYERS];
let handle = 0;
for (const t of TEAMS.slice(2)) {
  for (let i = 0; i < 6; i++) {
    const tier = clamp(Math.round(7 + (t.strength - 1400) / 70 + normal() * 0.7), 6, 11);
    players.push({ name: HANDLES[handle++], teamId: t.id, rank: { tier, subrank: 1 + Math.floor(rand() * 6) } });
  }
}

// One map's draft: teams mostly ban the opponent's comfort heroes and pick their own.
function draft(format: DraftFormat, team1: Spec, team2: Spec): DraftStep[] {
  const used = new Set<number>();
  return parsePickBanOrder(DEFAULT_ORDERS[format]).map((s) => {
    const me = s.team === 1 ? team1 : team2;
    const them = s.team === 1 ? team2 : team1;
    const open = HEROES.filter((h) => !used.has(h));
    const liked = (who: Spec) => open.filter((h) => who.comfort[h]);
    let hero: number;
    if (s.action === "ban") {
      const target = liked(them);
      hero = target.length > 0 && rand() < 0.65 ? pickWeighted(target, (h) => them.comfort[h] ** 2) : pick(open);
    } else {
      const mine = liked(me);
      hero = mine.length > 0 && rand() < 0.75 ? pickWeighted(mine, (h) => me.comfort[h] ** 1.5) : pick(open);
    }
    used.add(hero);
    return { ...s, heroId: hero };
  });
}

/** Comfort picks are worth a little: the draft's effect on the chance, in logit units. */
function draftEdge(steps: DraftStep[], team1: Spec, team2: Spec): number {
  const comfort = (side: 1 | 2, who: Spec) =>
    steps.reduce((sum, s) => sum + (s.team === side && s.action === "pick" && s.heroId ? (who.comfort[s.heroId] ?? 0) : 0), 0);
  return 0.035 * (comfort(1, team1) - comfort(2, team2));
}

const DAY = 86_400_000;
const FIRST_SHIFT = 48;
const LAST_GROUP_SHIFT = 66;
const DST_END = Date.UTC(2026, 9, 25);
function shiftStart(shift: number, division: "EU" | "NA"): string {
  const day = Date.UTC(2026, 7, 7) + (shift - FIRST_SHIFT) * 7 * DAY;
  // 21:00 in Amsterdam: 19:00 UTC in summer time, 20:00 UTC after 25 October; NA plays six hours later.
  const hour = (day >= DST_END ? 20 : 19) + (division === "NA" ? 6 : 0);
  return new Date(day + hour * 3_600_000).toISOString();
}

// The design's four earlier meetings, with their scores and team order.
const FIXED_MEETINGS: Record<number, { id: string; team1: string; team2: string; score: [number, number]; round: string }> = {
  48: { id: "sample-shift-48", team1: "velvet-syndicate", team2: "brass-lanterns", score: [0, 2], round: "group stage" },
  54: { id: "sample-shift-54", team1: "brass-lanterns", team2: "velvet-syndicate", score: [1, 2], round: "playoffs quarterfinal" },
  59: { id: "sample-shift-59", team1: "velvet-syndicate", team2: "brass-lanterns", score: [1, 2], round: "group stage" },
  63: { id: "sample-shift-63", team1: "brass-lanterns", team2: "velvet-syndicate", score: [2, 1], round: "group stage" },
};

/** The order in which a fixed score's maps were won: the winner of the series takes the first and the last. */
function fixedWinners(score: [number, number]): (1 | 2)[] {
  const first: 1 | 2 = score[0] > score[1] ? 1 : 2;
  const other: 1 | 2 = first === 1 ? 2 : 1;
  const losses = Math.min(score[0], score[1]);
  return losses === 0 ? [first, first] : [first, other, first];
}

function playMatch(args: { id: string; shift: number; division: "EU" | "NA"; team1: Spec; team2: Spec; bestOf: 1 | 3; round: string; winners?: (1 | 2)[] }): Match {
  const format: DraftFormat = args.shift >= 60 ? "3-ban" : "2-ban";
  const need = (args.bestOf + 1) / 2;
  const maps: Match["maps"] = [];
  const score: [number, number] = [0, 0];
  for (let mapNumber = 1; score[0] < need && score[1] < need; mapNumber++) {
    const steps = draft(format, args.team1, args.team2);
    const p1 = sigmoid((args.team1.strength - args.team2.strength) / 130 + draftEdge(steps, args.team1, args.team2) + 0.25 * normal());
    const winner = args.winners ? args.winners[mapNumber - 1] : rand() < p1 ? 1 : 2;
    score[winner - 1] += 1;
    maps.push({ mapNumber, format, steps, winner });
  }
  return {
    id: args.id,
    start: shiftStart(args.shift, args.division),
    division: args.division,
    shift: `Shift #${args.shift}`,
    round: args.round,
    bestOf: args.bestOf,
    team1Id: args.team1.team.id,
    team2Id: args.team2.team.id,
    score,
    maps,
  };
}

/** Random pairs; the stronger team is usually listed as team 1, as seeding would, so team 1 wins most maps. */
function pairs(ids: string[], avoid?: [string, string]): [string, string][] {
  for (;;) {
    const order = shuffle(ids);
    const result: [string, string][] = [];
    for (let i = 0; i < order.length; i += 2) result.push([order[i], order[i + 1]]);
    if (!avoid || !result.some(([a, b]) => (a === avoid[0] && b === avoid[1]) || (a === avoid[1] && b === avoid[0]))) return result;
  }
}
function seeded(a: string, b: string): [Spec, Spec] {
  const [strong, weak] = spec(a).strength >= spec(b).strength ? [spec(a), spec(b)] : [spec(b), spec(a)];
  return rand() < 0.88 ? [strong, weak] : [weak, strong];
}

const EU = TEAMS.filter((t) => t.division === "EU").map((t) => t.id);
const NA = TEAMS.filter((t) => t.division === "NA").map((t) => t.id);
const matches: Match[] = [];
for (let shift = FIRST_SHIFT; shift <= LAST_GROUP_SHIFT; shift++) {
  const fixed = FIXED_MEETINGS[shift];
  const euIds = fixed ? EU.filter((id) => id !== "brass-lanterns" && id !== "velvet-syndicate") : EU;
  if (fixed) {
    matches.push(
      playMatch({ id: fixed.id, shift, division: "EU", team1: spec(fixed.team1), team2: spec(fixed.team2), bestOf: 3, round: fixed.round, winners: fixedWinners(fixed.score) }),
    );
  }
  // Brass Lanterns and Velvet Syndicate only meet in the four fixed matches, as in the design's head to head.
  for (const [a, b] of pairs(euIds, fixed ? undefined : ["brass-lanterns", "velvet-syndicate"])) {
    const [team1, team2] = seeded(a, b);
    matches.push(playMatch({ id: `sample-shift-${shift}-${team1.team.code.toLowerCase()}-${team2.team.code.toLowerCase()}`, shift, division: "EU", team1, team2, bestOf: 3, round: "group stage" }));
  }
  for (const [a, b] of pairs(NA)) {
    const [team1, team2] = seeded(a, b);
    matches.push(playMatch({ id: `sample-shift-${shift}-${team1.team.code.toLowerCase()}-${team2.team.code.toLowerCase()}`, shift, division: "NA", team1, team2, bestOf: 1, round: "group stage" }));
  }
}

// The design's semifinal: upcoming, map 1 drafted up to step 12.
const SEMIFINAL_HEROES = [13, 2, 77, 10, 1, 81, 25, 11, 65, 20, 31, 58];
const semifinal: Match = {
  id: "sample-shift-67-semifinal",
  start: "2026-12-18T20:00:00.000Z",
  division: "EU",
  shift: "Shift #67",
  round: "playoffs semifinal",
  bestOf: 3,
  team1Id: "brass-lanterns",
  team2Id: "velvet-syndicate",
  score: [0, 0],
  maps: [
    {
      mapNumber: 1,
      format: "3-ban",
      steps: parsePickBanOrder(DEFAULT_ORDERS["3-ban"]).map((s, i) => (i < SEMIFINAL_HEROES.length ? { ...s, heroId: SEMIFINAL_HEROES[i] } : s)),
    },
  ],
};

const exportData = ExportSchema.parse({
  teams: TEAMS.map((t) => spec(t.id).team),
  players,
  // Newest first, as an export lists them; the semifinal is the newest.
  matches: [semifinal, ...matches.sort((a, b) => b.start.localeCompare(a.start))],
});
const dataset = buildDataset(exportData, { generatedAt: "2026-12-16T09:00:00Z", sample: true });

// The sample model: an Elo rating carried over from last season, a lean toward team 1, and a read of the draft.
// Its chances are kept only for the test set (Shift #52 onwards), the maps a real model is not trained on.
const TEST_FROM = 52;
const MEAN_STRENGTH = TEAMS.reduce((sum, t) => sum + t.strength, 0) / TEAMS.length;
const elo = new Map<string, number>(TEAMS.map((t) => [t.id, 1500 + 0.6 * (t.strength - MEAN_STRENGTH)]));
const mapsPlayed = new Map<string, number>(TEAMS.map((t) => [t.id, 0]));
const met = new Map<string, number>();
const pairKey = (a: string, b: string) => [a, b].sort().join("|");
const exportMaps: ModelExport["maps"] = [];
type Scored = { p: number; team1Won: boolean };
const scored: Scored[] = [];

for (const m of [...dataset.matches].filter((x) => x.id !== semifinal.id).sort((a, b) => a.start.localeCompare(b.start))) {
  const shift = Number(m.shift.replace(/\D/g, ""));
  const team1 = spec(m.team1Id);
  const team2 = spec(m.team2Id);
  for (const map of m.maps) {
    if (map.winner === undefined) continue;
    const r1 = elo.get(m.team1Id)!;
    const r2 = elo.get(m.team2Id)!;
    const expected = 1 / (1 + 10 ** ((r2 - r1) / 400));
    if (shift >= TEST_FROM) {
      const pre = clamp(sigmoid(logit(expected) + 0.15 + 0.1 * normal()), 0.05, 0.95);
      const final = clamp(sigmoid(logit(pre) + draftEdge(map.steps, team1, team2) + 0.08 * normal()), 0.04, 0.96);
      const n = map.steps.length;
      const curve = Array.from({ length: n + 1 }, (_, i) =>
        i === 0 ? round3(pre) : i === n ? round3(final) : round3(clamp(sigmoid(logit(pre) + (logit(final) - logit(pre)) * (i / n) + 0.04 * normal()), 0.03, 0.97)),
      );
      const ratingPoints = Math.round((expected - 0.5) * 100);
      exportMaps.push({
        matchId: m.id,
        team1Id: m.team1Id,
        team2Id: m.team2Id,
        mapNumber: map.mapNumber,
        heroIds: map.steps.map((s) => s.heroId!),
        curve,
        baseReasons: ratingPoints !== 0 ? [{ label: "DLNS rating gap", points: ratingPoints }] : [],
        dataCounts: { team1Maps: mapsPlayed.get(m.team1Id)!, team2Maps: mapsPlayed.get(m.team2Id)!, meetings: met.get(pairKey(m.team1Id, m.team2Id)) ?? 0 },
        inTestSet: true,
      });
      scored.push({ p: curve[n], team1Won: map.winner === 1 });
    }
    const change = 24 * ((map.winner === 1 ? 1 : 0) - expected);
    elo.set(m.team1Id, r1 + change);
    elo.set(m.team2Id, r2 - change);
    mapsPlayed.set(m.team1Id, mapsPlayed.get(m.team1Id)! + 1);
    mapsPlayed.set(m.team2Id, mapsPlayed.get(m.team2Id)! + 1);
  }
  met.set(pairKey(m.team1Id, m.team2Id), (met.get(pairKey(m.team1Id, m.team2Id)) ?? 0) + 1);
}

// The track record, computed from the test-set chances above: the model's pick is team 1 at 50% or more.
const testMaps = scored.length;
const modelCorrect = scored.filter((s) => (s.p >= 0.5) === s.team1Won).length;
const baselineCorrect = scored.filter((s) => s.team1Won).length;
const baselineRate = baselineCorrect / testMaps;
const BINS: [number, number][] = [
  [0.5, 0.6],
  [0.6, 0.7],
  [0.7, 0.8],
  [0.8, 1],
];
const calibration = BINS.map(([from, to]) => {
  const inBin = scored.filter((s) => {
    const fav = Math.max(s.p, 1 - s.p);
    return fav >= from && (fav < to || to === 1);
  });
  const favouriteWon = inBin.filter((s) => (s.p >= 0.5) === s.team1Won).length;
  const meanPredicted = inBin.length > 0 ? round3(inBin.reduce((sum, s) => sum + Math.max(s.p, 1 - s.p), 0) / inBin.length) : undefined;
  return { from, to, ...(meanPredicted !== undefined ? { meanPredicted } : {}), maps: inBin.length, favouriteWon };
});
const brier = (p: (s: Scored) => number) => round3(scored.reduce((sum, s) => sum + (p(s) - (s.team1Won ? 1 : 0)) ** 2, 0) / testMaps);

const brl = dataset.teamStats["brass-lanterns"];
const vlv = dataset.teamStats["velvet-syndicate"];
const modelExport = ModelExportSchema.parse({
  modelVersion: "sample",
  trackRecord: {
    modelVersion: "sample",
    testMaps,
    testPeriod: "Sep to Dec 2026",
    modelCorrect,
    baselineCorrect,
    brier: { model: brier((s) => s.p), baseline: brier(() => baselineRate), coinFlip: 0.25 },
    calibration,
  },
  maps: [
    {
      // The design's semifinal prediction, unchanged except for the data counts, which now come from the season.
      matchId: semifinal.id,
      team1Id: "brass-lanterns",
      team2Id: "velvet-syndicate",
      mapNumber: 1,
      heroIds: SEMIFINAL_HEROES,
      curve: [0.581, 0.583, 0.592, 0.59, 0.601, 0.612, 0.582, 0.571, 0.589, 0.608, 0.598, 0.6, 0.611],
      rangeTeam1Map: [0.54, 0.68],
      baseReasons: [
        { label: "DLNS rating gap", points: 6 },
        { label: "Recent form", points: 2 },
      ],
      dataCounts: { team1Maps: brl.maps.won + brl.maps.lost, team2Maps: vlv.maps.won + vlv.maps.lost, meetings: 4 },
      suggestions: {
        "12": [
          {
            forTeam: 2,
            when: "now",
            items: [
              { heroId: 27, pTeamMap: 0.43, delta: 4 },
              { heroId: 15, pTeamMap: 0.42, delta: 3 },
              { heroId: 4, pTeamMap: 0.41, delta: 2 },
            ],
          },
          {
            forTeam: 1,
            when: "next",
            items: [
              { heroId: 8, delta: 2 },
              { heroId: 6, delta: 2 },
              { heroId: 12, delta: 1 },
            ],
          },
        ],
      },
    },
    ...exportMaps,
  ],
});

/** Two-space JSON with every object or array that holds no other on one line: short, and still readable in a diff. */
function format(value: unknown): string {
  const oneLine = (leaf: string) => leaf.replace(/\s*\n\s*/g, " ").replace(/\[ /g, "[").replace(/ \]/g, "]");
  return `${JSON.stringify(value, null, 2).replace(/\{[^{}[\]]*\}|\[[^{}[\]]*\]/g, oneLine)}\n`;
}
writeFileSync("data/sample/dlns.json", format(dataset));
writeFileSync("data/sample/model-export.json", format(modelExport));
console.log(
  `Sample season: ${dataset.teams.length} teams, ${dataset.matches.length} matches, ${dataset.draftedMaps} drafted maps. ` +
    `Test set: ${testMaps} maps, model ${modelCorrect} right (${Math.round((modelCorrect / testMaps) * 100)}%), ` +
    `team 1 ${baselineCorrect} (${Math.round(baselineRate * 100)}%).`,
);
