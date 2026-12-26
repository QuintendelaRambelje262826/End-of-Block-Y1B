"""Last step: build the final model and everything the service needs.

The model in one line: the chance that team 1 wins is the Elo formula on

    strength + draft points of team 1    against    strength + draft points of team 2

    strength        the average rating of the six players      (player_ratings.py)
    draft points    how strong the picked heroes are right now (hero_stats.py)

Input:  the files of the earlier steps, the private games (private_games.py) and the hero wins (hero_stats.py)
Output: data/processed/strengths.csv         strength and draft points of both teams at the start of every pro map
                                             (site1 and site2: with the last known players instead of the real ones)
        data/processed/draft_evidence.csv    how the draft and the result of a game go together, without names or dates
        service/model.json                   everything the service needs to answer the site

Run from the project folder:  uv run python src/build_model.py
Add --no-private-games to build a model that never saw a scrim.
"""

from __future__ import annotations

import argparse
import json
import re

import numpy as np
import pandas as pd

import evaluation
from hero_stats import FIRST_DAY, POINTS_PER_PERCENT, WINDOW_DAYS, draft_points, load_hero_points
from http_client import PROJECT_DIR
from player_ratings import PROCESSED, PlayerRatings, chance, load_private_games, load_pro_maps, replay

MODEL_FILE = PROJECT_DIR / "service" / "model.json"
RERUNS = 200  # how many times the ratings are calculated again for the likely range
CALIBRATION_BINS = [0.5, 0.6, 0.7, 0.8, 1.0]  # the groups on the site: we said 50-60%, 60-70%, 70-80%, more than 80%


def team_id(name: str) -> str:
    """'Virtus.pro' -> 'virtus-pro'. The site has to use the same ids."""
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def game_strengths(games: pd.DataFrame, hero_points: pd.DataFrame) -> tuple[pd.DataFrame, PlayerRatings]:
    """Strength and draft points of both teams at the start of every game, and the ratings after the last game."""
    strengths, ratings = replay(games)
    # replay returns the games in time order, so put `games` in the same order before we add the drafts
    games = games.set_index("map_uid").loc[strengths.index]
    days = games["start"].dt.tz_localize(None).dt.normalize()  # the date without the time, like in hero_points
    for side in (1, 2):
        strengths[f"draft{side}"] = [draft_points(hero_points, day, heroes) for day, heroes in zip(days, games[f"heroes{side}"])]
    return strengths.round(1), ratings


def draft_evidence(games: pd.DataFrame, strengths: pd.DataFrame, night_shift: pd.Series) -> pd.DataFrame:
    """All games with two full drafts from before the final test, to measure how much a draft counts.

    No names, no dates and rounded numbers, because the private games are in here too.
    """
    # from the first day with two full weeks of hero stats, up to the final test
    first = pd.Timestamp(FIRST_DAY, tz="UTC") + pd.Timedelta(days=WINDOW_DAYS)
    games = games[(games["heroes1"].str.len() == 6) & (games["heroes2"].str.len() == 6)
                  & (games["start"] >= first) & (games["end"] < evaluation.TEST_START)]

    s = strengths.loc[games["map_uid"]]
    # private games have no team names, that is how we recognise them
    kind = np.where(games["team1"].isna(), "private game",
                    np.where(games["map_uid"].isin(night_shift), "Night Shift map", "other pro map"))
    evidence = pd.DataFrame({
        "kind": kind,
        "strength_difference": (s["strength1"] - s["strength2"]).round().to_numpy(),
        # back from rating points to win rate percents, because the notebook has to find out what 1% is worth
        "draft_percent": ((s["draft1"] - s["draft2"]) / POINTS_PER_PERCENT).round(1).to_numpy(),
        "team1_win": games["team1_win"].to_numpy(),
    })
    return evidence.sort_values(list(evidence.columns))  # sorted by value, so the order says nothing about the date


def rerun_strengths(games: pd.DataFrame, lineups: dict[str, list]) -> dict[str, list[int]]:
    """The strength of every team if other games had been played: the ratings again on a random draw of days.

    This is a bootstrap. In every rerun a day counts zero, one or more times. When a team's strength depends on a few
    lucky days it changes a lot between the reruns, and the likely range on the site gets wide.
    """
    day_number, days = pd.factorize(games["start"].dt.date)  # every day gets a number: 0, 1, 2, ...
    rng = np.random.default_rng(0)  # a fixed seed, so everyone builds the same model
    strengths = {team: [] for team in lineups}
    for _ in range(RERUNS):
        # draw as many days as there are, with replacement, and count how often every day was drawn
        times_drawn = np.bincount(rng.integers(len(days), size=len(days)), minlength=len(days))
        # a game of a day that was drawn twice counts double, a day that was not drawn does not count
        _, ratings = replay(games.assign(weight=times_drawn[day_number]))
        for team, players in lineups.items():
            strengths[team].append(round(ratings.strength(players)))
    return strengths


def team_table(data: pd.DataFrame, games: pd.DataFrame, ratings: PlayerRatings) -> dict[str, dict]:
    """Every team that ever played a Night Shift map, as the service needs it."""
    night_shift = data[data["is_dlns"]]
    names = sorted(set(night_shift["team1"]) | set(night_shift["team2"]))
    lineups = {name: ratings.lineup(name) for name in names}  # the site only knows teams: use the last known players
    reruns = rerun_strengths(games, lineups)

    teams = {}
    for name in names:
        # the site shows on how many maps a chance is based, and how often two teams have met before
        own = night_shift[(night_shift["team1"] == name) | (night_shift["team2"] == name)]
        opponent = own["team1"].where(own["team1"] != name, own["team2"])
        teams[team_id(name)] = {
            "name": name,
            "maps": len(own),
            "meetings": {team_id(other): int(n) for other, n in own.groupby(opponent)["series_uid"].nunique().items()},
            "strength": round(ratings.strength(lineups[name]), 1),
            "reruns": reruns[name],
        }
    assert len(teams) == len(names), "two Night Shift teams have the same id"
    return teams


def track_record(data: pd.DataFrame, strengths: pd.DataFrame, version: str) -> dict:
    """The final test for the site (GET /track-record): with the last known players, because the site has no others."""
    def model(train, test):
        s = strengths.loc[test["map_uid"]]
        return chance(s["site1"] + s["draft1"], s["site2"] + s["draft2"])

    # the site talks about the favourite: the team with a chance of 50% or more. How often did it win?
    results = evaluation.final_test(data, model).set_index("map_uid")
    favourite = results["p"].where(results["p"] >= 0.5, 1 - results["p"])
    favourite_won = (results["p"] >= 0.5) == (results["team1_win"] == 1)

    # Our dataset shuffles team 1 and team 2. "Always team 1" is about the order on the match page, so shuffle back.
    maps = data[data["has_draft"]].set_index("map_uid")
    first_team_won = (maps["team1_win"] == 1) != maps["swapped"]
    how_often = first_team_won[maps["datetime_utc"] < evaluation.TEST_START].mean()
    first_team_won = first_team_won[results.index]

    # calibration: when we said 60 to 70%, did the favourite win 60 to 70% of those maps?
    bins = []
    for low, high in zip(CALIBRATION_BINS, CALIBRATION_BINS[1:]):
        inside = (favourite >= low) & ((favourite < high) | (high == 1))  # the last group includes exactly 100%
        if inside.any():
            bins.append({"from": low, "to": high, "meanPredicted": round(favourite[inside].mean(), 3),
                         "maps": int(inside.sum()), "favouriteWon": int(favourite_won[inside].sum())})
    dates = pd.to_datetime(results["datetime_utc"])
    return {
        "modelVersion": version,
        "testMaps": len(results),
        "testPeriod": f"{dates.min():%b} to {dates.max():%b %Y}",
        "modelCorrect": int(favourite_won.sum()),
        "baselineCorrect": int(first_team_won.sum()),
        # brier score: the average squared distance between the chance and the result. Lower is better
        "brier": {
            "model": round(((results["p"] - results["team1_win"]) ** 2).mean(), 4),
            "baseline": round(((how_often - first_team_won) ** 2).mean(), 4),
            "coinFlip": 0.25,
        },
        "calibration": bins,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the final model for the site.")
    parser.add_argument("--no-private-games", action="store_true", help="build a model that never saw a scrim")
    args = parser.parse_args()

    # 1. the strength of both teams at the start of every game, and the ratings of today
    data = evaluation.load_data()
    pro_maps = load_pro_maps()
    games = pro_maps if args.no_private_games else pd.concat([pro_maps, load_private_games()])
    hero_points = load_hero_points()
    strengths, ratings = game_strengths(games, hero_points)

    # 2. the files for the notebooks. Only pro maps get a row with strengths, because private games stay out of the repo
    strengths.loc[pro_maps["map_uid"]].to_csv(PROCESSED / "strengths.csv")
    night_shift = data.loc[data["is_dlns"], "map_uid"]
    draft_evidence(games, strengths, night_shift).to_csv(PROCESSED / "draft_evidence.csv", index=False)

    # 3. the file for the service
    version = f"player-ratings-{games['start'].max():%Y-%m-%d}" + ("-no-private-games" if args.no_private_games else "")
    model = {
        "modelVersion": version,
        "trackRecord": track_record(data, strengths, version),
        # the last row holds the newest hero strengths
        "heroPoints": {str(hero): round(points, 1) for hero, points in hero_points.iloc[-1].items()},
        "teams": team_table(data, games, ratings),
    }
    MODEL_FILE.parent.mkdir(exist_ok=True)
    MODEL_FILE.write_text(json.dumps(model, ensure_ascii=False), encoding="utf-8")
    print(f"Saved {version}: {len(model['teams'])} teams, {len(games)} games")


if __name__ == "__main__":
    main()
