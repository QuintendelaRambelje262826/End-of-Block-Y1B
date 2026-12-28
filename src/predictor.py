"""Helpers to turn a trained model into "Team A x% vs Team B y%"."""

from __future__ import annotations

from datetime import datetime, timezone
from math import comb

import pandas as pd

from build_dataset import hero_column
from features import MatchHistory, TeamSide


def matchup_row(history: MatchHistory, team1: str, team2: str, heroes1: list[str], heroes2: list[str],
                feature_columns: list[str], team1_side: str | None = None,
                when: datetime | None = None) -> pd.DataFrame:
    """One row with the same columns the model was trained on, for a match that hasn't been played.

    Players are not passed in: each team's most recent known lineup is used.
    """
    when = when or datetime.now(timezone.utc)
    row = history.features(TeamSide(team1, heroes1, []), TeamSide(team2, heroes2, []), when)
    row["t1_is_amber"] = {"amber": 1, "sapphire": 0}.get(team1_side or "", float("nan"))
    for col in feature_columns:
        if col.startswith("hero_"):
            row[col] = int(col in {hero_column(h) for h in heroes1}) - int(col in {hero_column(h) for h in heroes2})
    return pd.DataFrame([row])[feature_columns]


def map_win_probability(model, history: MatchHistory, team1: str, team2: str, heroes1: list[str],
                        heroes2: list[str], feature_columns: list[str], team1_side: str | None = None) -> float:
    """P(team1 wins the map), averaged over both team orders so the answer doesn't depend on who is 'team1'."""
    other_side = {"amber": "sapphire", "sapphire": "amber"}.get(team1_side or "")
    forward = matchup_row(history, team1, team2, heroes1, heroes2, feature_columns, team1_side)
    backward = matchup_row(history, team2, team1, heroes2, heroes1, feature_columns, other_side)
    p_forward = model.predict_proba(forward)[0, 1]
    p_backward = model.predict_proba(backward)[0, 1]
    return float((p_forward + (1 - p_backward)) / 2)


def series_win_probability(p_map: float, best_of: int) -> float:
    """P(winning a best-of-N series) if every map is won with probability p_map."""
    need = best_of // 2 + 1
    return sum(comb(need - 1 + lost, lost) * p_map**need * (1 - p_map) ** lost for lost in range(need))
