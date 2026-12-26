"""Last step: build the final model and everything the service needs. Run it again before every Night Shift.

The model in one line: the chance that team 1 wins is the Elo formula on

    strength + draft points of team 1    against    strength + draft points of team 2

    strength        the average rating of the best three players    (player_ratings.py)
    draft points    how strong the picked heroes are right now      (hero_stats.py)

Input:  the files of the earlier steps and the hero wins of hero_stats.py
Output: data/processed/strengths.csv    for every pro map: the strength of both teams with the players who really play
                                        if the API knows them (strength1, strength2), what our site knew one day
                                        before (site1, site2), and the draft points (draft1, draft2)
        service/model.json              everything the service needs to answer the site

Run from the project folder:  uv run python src/build_model.py
"""

from __future__ import annotations

import json
import re

import numpy as np
import pandas as pd

import evaluation
from hero_stats import draft_points, load_hero_points
from http_client import PROJECT_DIR
from player_ratings import FILE_AGE, PROCESSED, PlayerRatings, chance, load_pro_maps, replay

MODEL_FILE = PROJECT_DIR / "service" / "model.json"
RERUNS = 200  # how many times the ratings are calculated again for the likely range
MIN_MAPS = 3  # the site shows no chance when a team has played fewer Night Shift maps than this
CALIBRATION_BINS = [0.5, 0.6, 0.7, 0.8, 1.0]  # the groups on the site: we said 50-60%, 60-70%, 70-80%, more than 80%


def team_id(name: str) -> str:
    """'Virtus.pro' -> 'virtus-pro'. The site has to use the same ids."""
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def map_strengths(maps: pd.DataFrame, hero_points: pd.DataFrame) -> tuple[pd.DataFrame, PlayerRatings]:
    """The strength and the draft points of both teams for every map, and the ratings after the last map."""
    strengths, ratings = replay(maps)
    # replay returns the maps in time order, so put `maps` in the same order before we add the drafts
    maps = maps.set_index("map_uid").loc[strengths.index]
    days = maps["start"].dt.tz_localize(None).dt.normalize()  # the date without the time, like in hero_points
    for side in (1, 2):
        strengths[f"draft{side}"] = [draft_points(hero_points, day, heroes) for day, heroes in zip(days, maps[f"heroes{side}"])]
    return strengths.round(1), ratings


def rerun_strengths(maps: pd.DataFrame, lineups: dict[str, list]) -> dict[str, list[int]]:
    """The strength of every team if other maps had been played: the ratings again on a random draw of days.

    This is a bootstrap. In every rerun a day counts zero, one or more times. When a team's strength depends on a few
    lucky days it changes a lot between the reruns, and the likely range on the site gets wide.
    """
    day_number, days = pd.factorize(maps["start"].dt.date)  # every day gets a number: 0, 1, 2, ...
    rng = np.random.default_rng(0)  # a fixed seed, so everyone builds the same model
    strengths = {team: [] for team in lineups}
    for _ in range(RERUNS):
        # draw as many days as there are, with replacement, and count how often every day was drawn
        times_drawn = np.bincount(rng.integers(len(days), size=len(days)), minlength=len(days))
        # a map of a day that was drawn twice counts twice, a map of a day that was not drawn does not count
        _, ratings = replay(maps.assign(times=times_drawn[day_number]))
        for team, players in lineups.items():
            strengths[team].append(round(ratings.strength(players)))
    return strengths


def team_table(data: pd.DataFrame, maps: pd.DataFrame, ratings: PlayerRatings) -> dict[str, dict]:
    """Every team that ever played a Night Shift map, as the service needs it."""
    night_shift = data[data["is_dlns"]]
    names = sorted(set(night_shift["team1"]) | set(night_shift["team2"]))
    lineups = {name: ratings.lineup(name) for name in names}  # the site only knows teams: use the last known players
    reruns = rerun_strengths(maps, lineups)

    teams = {}
    for name in names:
        # The site also shows how many Night Shift maps a team has played, and how often two teams have met at Night
        # Shift. The strength itself comes from all pro maps of the players, so usually from many more.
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


def shown_on_site(data: pd.DataFrame, file_age: pd.Timedelta = FILE_AGE) -> pd.Series:
    """For every Night Shift map: would the site show a chance? True or False, with the map_uid as index.

    Only when both teams had played MIN_MAPS Night Shift maps or more at the moment that the file was made.
    """
    night_shift = data[data["is_dlns"]]
    dates = pd.to_datetime(night_shift["datetime_utc"])
    shown = {}
    for date, game in zip(dates, night_shift.itertuples()):
        in_file = night_shift[dates < date - file_age]
        played = [((in_file["team1"] == team) | (in_file["team2"] == team)).sum() for team in (game.team1, game.team2)]
        shown[game.map_uid] = min(played) >= MIN_MAPS
    return pd.Series(shown)


def track_record(data: pd.DataFrame, strengths: pd.DataFrame, version: str) -> dict:
    """How good would the site have been on the final test? For GET /track-record.

    So with a file of one day old, and only the maps for which it would have shown a chance. The baseline is the one on
    the site: the first team on the match page always wins. That is easier to beat than the team Elo.

    Two small differences with a real file of one day old: the hero points are from the day of the map, and for a map
    without a real start time the strengths are two days older (see load_pro_maps).
    """
    def model(train, test):
        s = strengths.loc[test["map_uid"]]
        return chance(s["site1"] + s["draft1"], s["site2"] + s["draft2"])

    results = evaluation.final_test(data, model).set_index("map_uid")
    results = results[shown_on_site(data)[results.index]]
    # the site talks about the favourite: the team with a chance of 50% or more. How often did it win?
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
    # 1. the strength of both teams at the start of every map, and the ratings of today
    data, maps = evaluation.load_data(), load_pro_maps()
    hero_points = load_hero_points()
    strengths, ratings = map_strengths(maps, hero_points)
    strengths.to_csv(PROCESSED / "strengths.csv")  # for the notebooks

    # 2. the file for the service
    version = f"player-ratings-{maps['start'].max():%Y-%m-%d}"
    model = {
        "modelVersion": version,
        "trackRecord": track_record(data, strengths, version),
        # the last row holds the newest hero strengths
        "heroPoints": {str(hero): round(points, 1) for hero, points in hero_points.iloc[-1].items()},
        "teams": team_table(data, maps, ratings),
    }
    MODEL_FILE.parent.mkdir(exist_ok=True)
    MODEL_FILE.write_text(json.dumps(model, ensure_ascii=False), encoding="utf-8")
    print(f"Saved {version}: {len(model['teams'])} teams, {len(maps)} maps")


if __name__ == "__main__":
    main()
