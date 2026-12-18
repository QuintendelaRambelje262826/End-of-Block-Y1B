import type { BestOf } from "@/lib/probability";
import type { DraftStep } from "@/lib/draft";
import type { Hero, RankedHeroStats, RankInfo } from "@/lib/deadlock-api";
import type { Player, Prediction, Team, TeamStats, TrackRecord } from "@/lib/schemas";
import type { MatchLite } from "@/lib/teams";

/** Everything the Predict page needs in the browser, prepared by app/page.tsx on the server. */
export type PredictData = {
  teams: Team[];
  teamStats: Record<string, TeamStats>;
  players: Player[];
  matches: MatchLite[];
  heroes: Hero[];
  ranks: RankInfo[];
  heroStatsDlns: Record<string, { maps: number; won: number }>;
  heroStatsRanked: RankedHeroStats | null;
  trackRecord: TrackRecord;
  initial: {
    /** The match the page was opened for (/predict/[id], or the next match on /); it stays chosen until the teams change. */
    matchId?: string;
    /** a and b are team 1 and team 2 as the model sees them; `flipped` shows them the other way round. */
    pair: Pair;
    steps: DraftStep[];
    bestOf: BestOf;
    prediction: Prediction | null;
    error: PredictError | null;
  };
};

export type Pair = { a: string; b: string; flipped: boolean };
export type Status = "ready" | "loading" | "error";
export type PredictError = "unavailable" | "not_covered" | "no_pair" | "network";
