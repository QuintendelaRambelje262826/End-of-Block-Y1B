/**
 * zod schemas for every file from Person A and every answer from Person C (build brief, section 5).
 * Bad data fails loudly at build time or in the route handler, never silently on the page.
 */
import { z } from "zod";
import { emptyDraft, isPrefixFilled, type DraftStep } from "./draft";

const chance = z.number().min(0).max(1);
const side = z.union([z.literal(1), z.literal(2)]);
const count = z.number().int().min(0);
const bestOf = z.union([z.literal(1), z.literal(3), z.literal(5)]);

export const RoleSchema = z.enum(["brawler", "marksman", "mystic", "healer", "assassin"]);

export const TeamSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  code: z.string().regex(/^[A-Z0-9]{2,5}$/, { error: "A team code is 2 to 5 capital letters or digits" }),
  division: z.enum(["EU", "NA", "APAC"]),
  logoUrl: z.url().optional(),
  color: z.string().optional(),
});

export const DraftStepSchema = z.object({
  step: z.number().int().min(1).max(18),
  team: side,
  action: z.enum(["ban", "pick"]),
  heroId: z.number().int().positive().optional(),
});

const formatSchema = z.enum(["2-ban", "3-ban"]);

/** Checks one map's draft: numbering, length, picks and bans per team, done steps first, no hero twice. */
function checkDraft(steps: DraftStep[], format: z.infer<typeof formatSchema>, ctx: z.RefinementCtx, path: (string | number)[]) {
  const expected = emptyDraft(format).length;
  if (steps.length !== expected) {
    ctx.addIssue({ code: "custom", path, message: `A ${format} draft has ${expected} steps, this one has ${steps.length}` });
    return;
  }
  steps.forEach((s, i) => {
    if (s.step !== i + 1) ctx.addIssue({ code: "custom", path: [...path, i, "step"], message: `Step ${i + 1} is numbered ${s.step}` });
  });
  const bansEach = format === "3-ban" ? 3 : 2;
  for (const team of [1, 2] as const) {
    const bans = steps.filter((s) => s.team === team && s.action === "ban").length;
    const picks = steps.filter((s) => s.team === team && s.action === "pick").length;
    if (bans !== bansEach || picks !== 6) {
      ctx.addIssue({ code: "custom", path, message: `Team ${team} has ${bans} bans and ${picks} picks; a ${format} draft has ${bansEach} and 6` });
    }
  }
  if (!isPrefixFilled(steps)) ctx.addIssue({ code: "custom", path, message: "A draft step is done after an empty one" });
  const heroes = steps.flatMap((s) => (s.heroId === undefined ? [] : [s.heroId]));
  if (new Set(heroes).size !== heroes.length) ctx.addIssue({ code: "custom", path, message: "A hero appears twice in one draft" });
}

export const MapResultSchema = z
  .object({
    mapNumber: z.number().int().min(1).max(5),
    format: formatSchema,
    /** Empty for past maps without draft data. */
    steps: z.array(DraftStepSchema),
    winner: side.optional(),
  })
  .superRefine((map, ctx) => {
    if (map.steps.length > 0) checkDraft(map.steps, map.format, ctx, ["steps"]);
  });

export const MatchSchema = z
  .object({
    id: z.string().min(1),
    /** Stored in UTC, so string order is time order whatever zone the export used. */
    start: z.iso.datetime({ offset: true }).transform((s) => new Date(s).toISOString()),
    division: z.string().min(1),
    shift: z.string().min(1),
    round: z.string().min(1),
    bestOf,
    team1Id: z.string().min(1),
    team2Id: z.string().min(1),
    score: z.tuple([count, count]).optional(),
    maps: z.array(MapResultSchema),
  })
  .superRefine((m, ctx) => {
    if (m.team1Id === m.team2Id) ctx.addIssue({ code: "custom", path: ["team2Id"], message: "A team can't play itself" });
    const need = (m.bestOf + 1) / 2;
    if (m.score && (m.score[0] > need || m.score[1] > need)) {
      ctx.addIssue({ code: "custom", path: ["score"], message: `A best of ${m.bestOf} ends at ${need} maps` });
    }
    if (m.score && m.score[0] >= need && m.score[1] >= need) {
      ctx.addIssue({ code: "custom", path: ["score"], message: `Only one team can reach ${need} maps in a best of ${m.bestOf}` });
    }
    const numbers = m.maps.map((map) => map.mapNumber);
    if (new Set(numbers).size !== numbers.length) ctx.addIssue({ code: "custom", path: ["maps"], message: "Two maps share a map number" });
    if (numbers.some((n) => n > m.bestOf)) ctx.addIssue({ code: "custom", path: ["maps"], message: `A best of ${m.bestOf} has no map ${Math.max(...numbers)}` });
  });

export const RankSchema = z.object({ tier: z.number().int().min(0).max(11), subrank: z.number().int().min(1).max(6) });

export const PlayerSchema = z.object({
  name: z.string().min(1),
  teamId: z.string().min(1),
  /** Steam64 id. The Deadlock API wants the account id: steam64 - 76561197960265728. */
  steamId: z.string().regex(/^\d{17}$/).optional(),
  /** Filled by scripts/import-data.ts from the Deadlock API. */
  rank: RankSchema.optional(),
});

const record = z.object({ won: count, lost: count });

const heroMaps = z.object({ heroId: z.number().int().positive(), maps: count });
const heroMapsWon = z.object({ heroId: z.number().int().positive(), maps: count, won: count });

export const TeamStatsSchema = z.object({
  /** Elo-style DLNS rating, 1500 is average. */
  rating: z.number(),
  ratingRank: z.number().int().min(1),
  matches: record,
  maps: record,
  /** Last five matches, oldest first. */
  form: z.array(z.enum(["W", "L"])).max(5),
  /** Most picked heroes this season, DLNS only. */
  comfortHeroes: z.array(heroMapsWon),
  /**
   * How the team drafts, over its decided maps with a recorded draft (`maps`, the denominator for every
   * rate): heroes it picked with maps won, heroes it banned, and heroes opponents banned against it.
   */
  draft: z
    .object({ maps: count, picks: z.array(heroMapsWon), bans: z.array(heroMaps), bannedAgainst: z.array(heroMaps) })
    .optional(),
});

export const DatasetSchema = z
  .object({
    /** True for the sample data with fictional teams. */
    sample: z.boolean(),
    /** The start of the latest finished match; missing when none is finished yet. */
    dataUpTo: z.iso.datetime({ offset: true }).optional(),
    generatedAt: z.iso.datetime({ offset: true }),
    /** The season start the stats were derived from (`import-data --since`); missing when every match counts. */
    seasonStart: z.iso.datetime({ offset: true }).optional(),
    teams: z.array(TeamSchema).min(2),
    players: z.array(PlayerSchema),
    matches: z.array(MatchSchema),
    teamStats: z.record(z.string(), TeamStatsSchema),
    /** DLNS picks per hero id: maps picked and maps won, and maps banned. */
    heroStats: z.record(z.string(), z.object({ maps: count, won: count, bans: count.optional() })),
    /** Decided maps with a recorded draft: the denominator for pick and ban rates. */
    draftedMaps: count.optional(),
  })
  .superRefine((d, ctx) => {
    const ids = new Set(d.teams.map((t) => t.id));
    if (ids.size !== d.teams.length) ctx.addIssue({ code: "custom", path: ["teams"], message: "Two teams share an id" });
    if (new Set(d.teams.map((t) => t.code)).size !== d.teams.length) {
      ctx.addIssue({ code: "custom", path: ["teams"], message: "Two teams share a code" });
    }
    d.matches.forEach((m, i) => {
      for (const key of ["team1Id", "team2Id"] as const) {
        if (!ids.has(m[key])) ctx.addIssue({ code: "custom", path: ["matches", i, key], message: `Unknown team "${m[key]}"` });
      }
    });
    d.players.forEach((p, i) => {
      if (!ids.has(p.teamId)) ctx.addIssue({ code: "custom", path: ["players", i, "teamId"], message: `Unknown team "${p.teamId}"` });
    });
    for (const key of Object.keys(d.teamStats)) {
      if (!ids.has(key)) ctx.addIssue({ code: "custom", path: ["teamStats", key], message: `Unknown team "${key}"` });
    }
  });

/** The answer of the model (lib/win-model.ts) and of the prediction service. */
export const PredictionSchema = z
  .object({
    modelVersion: z.string().min(1),
    /** Team 1's chance to win the map, with the draft so far. */
    pTeam1Map: chance,
    rangeTeam1Map: z.tuple([chance, chance]),
    beforeDraft: z.object({ pTeam1Map: chance }),
    /** Percentage points for team 1, added to an even 50%. */
    reasons: z.array(z.object({ label: z.string().min(1), points: z.number() })),
    /** Night Shift maps of each team, and matches against each other. */
    dataCounts: z.object({ team1Maps: count, team2Maps: count, meetings: count }),
    /** Team 1's map chance after each done step; step 0 is before the draft. */
    draftCurve: z.array(z.object({ step: count, pTeam1Map: chance })).min(1),
    suggestions: z.array(
      z.object({
        forTeam: side,
        /** "now": the team on the clock; "next": that team's next pick, after the other team's step. */
        when: z.enum(["now", "next"]),
        /** The team's own map chance after the pick, and the points the pick adds to it. */
        items: z.array(z.object({ heroId: z.number().int().positive(), pTeamMap: chance, delta: z.number() })),
      }),
    ),
  })
  .refine((p) => p.rangeTeam1Map[0] <= p.pTeam1Map && p.pTeam1Map <= p.rangeTeam1Map[1], { path: ["rangeTeam1Map"], error: "The likely range must contain the win chance" });

/** The model's results on its test maps. */
export const TrackRecordSchema = z
  .object({
    modelVersion: z.string().min(1),
    testMaps: z.number().int().positive(),
    testPeriod: z.string().min(1),
    /** Test maps where the team the model favoured won. */
    modelCorrect: count,
    /** Test maps that team 1 won: the "always team 1" baseline. */
    baselineCorrect: count,
    brier: z.object({ model: z.number().min(0).max(1), baseline: z.number().min(0).max(1), coinFlip: z.literal(0.25) }),
    /** Bins of the favourite's chance; together they cover every test map. */
    calibration: z
      .array(
        z.object({
          from: chance,
          to: chance,
          /** Average chance the model gave the favourite in this bin; the bin's middle when missing. */
          meanPredicted: chance.optional(),
          maps: count,
          favouriteWon: count,
        }),
      )
      .min(1),
  })
  .superRefine((t, ctx) => {
    if (t.modelCorrect > t.testMaps || t.baselineCorrect > t.testMaps) {
      ctx.addIssue({ code: "custom", message: "More correct maps than test maps" });
    }
    const maps = t.calibration.reduce((sum, b) => sum + b.maps, 0);
    const won = t.calibration.reduce((sum, b) => sum + b.favouriteWon, 0);
    if (maps !== t.testMaps) ctx.addIssue({ code: "custom", path: ["calibration"], message: `Bins hold ${maps} maps, the test has ${t.testMaps}` });
    if (won !== t.modelCorrect) {
      ctx.addIssue({ code: "custom", path: ["calibration"], message: `Favourites won ${won} maps in the bins, but ${t.modelCorrect} in total` });
    }
    t.calibration.forEach((b, i) => {
      if (b.favouriteWon > b.maps) ctx.addIssue({ code: "custom", path: ["calibration", i], message: "More wins than maps" });
    });
  });

/** What the model said about finished maps, before they were played, and its track record (src/export_site.py). */
export const ModelExportSchema = z.object({
  trackRecord: TrackRecordSchema,
  maps: z
    .array(
      z
        .object({
          matchId: z.string().min(1),
          team1Id: z.string().min(1),
          team2Id: z.string().min(1),
          mapNumber: z.number().int().min(1),
          /** The heroes the chance has seen, in step order. */
          heroIds: z.array(z.number().int().positive()),
          /** Team 1's map chance before the draft, and after each of those heroes. */
          curve: z.array(chance),
          /** Only maps of the test set show the model's chance next to the result. */
          inTestSet: z.boolean().optional(),
        })
        .refine((m) => m.curve.length === m.heroIds.length + 1, { path: ["curve"], error: "The curve needs one value before the draft and one per hero" }),
    )
    .superRefine((maps, ctx) => {
      const seen = new Set<string>();
      maps.forEach((m, i) => {
        const key = `${m.matchId} map ${m.mapNumber}`;
        if (seen.has(key)) ctx.addIssue({ code: "custom", path: [i], message: `${key} appears twice` });
        seen.add(key);
      });
    }),
});

export type Team = z.infer<typeof TeamSchema>;
export type MapResult = z.infer<typeof MapResultSchema>;
export type Match = z.infer<typeof MatchSchema>;
export type Player = z.infer<typeof PlayerSchema>;
export type Rank = z.infer<typeof RankSchema>;
export type TeamStats = z.infer<typeof TeamStatsSchema>;
export type Dataset = z.infer<typeof DatasetSchema>;
export type Prediction = z.infer<typeof PredictionSchema>;
export type Suggestion = Prediction["suggestions"][number];
export type TrackRecord = z.infer<typeof TrackRecordSchema>;
export type ModelExport = z.infer<typeof ModelExportSchema>;
export type Role = z.infer<typeof RoleSchema>;

/** The body of POST /api/predict, the same as the prediction service gets. */
export const PredictRequestSchema = z
  .object({
    /** The DLNS match being predicted; missing for a what-if between two teams. */
    matchId: z.string().min(1).max(64).optional(),
    team1Id: z.string().min(1).max(64),
    team2Id: z.string().min(1).max(64),
    bestOf,
    mapNumber: z.number().int().min(1).max(5),
    // At most 18 steps: a longer list is refused before its items are even looked at.
    draft: z.object({ format: formatSchema, steps: z.array(DraftStepSchema).max(18) }),
  })
  .superRefine((r, ctx) => {
    if (r.team1Id === r.team2Id) ctx.addIssue({ code: "custom", path: ["team2Id"], message: "Choose two different teams" });
    if (r.draft.steps.length > 0) checkDraft(r.draft.steps, r.draft.format, ctx, ["draft", "steps"]);
  });

export type PredictRequest = z.infer<typeof PredictRequestSchema>;
