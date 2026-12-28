"""Step 6: build the final model, with everything the site and the service need. Run it again before every Night Shift.

The model in one line: the chance that team 1 wins is the Elo formula on

    strength + draft points of team 1    against    strength + draft points of team 2

    strength        the average rating of the best three players    (player_ratings.py)
    draft points    how strong the picked heroes are right now      (hero_stats.py)

Input:  the files of the earlier steps and the hero wins of hero_stats.py
Output: data/processed/strengths.csv    for every pro map: the strength of both teams with the players who really play
                                        if the API knows them (strength1, strength2), what our site knew one day
                                        before (site1, site2), and the draft points (draft1, draft2)
        service/model.json              everything the site and the service need to give a chance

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
RERUNS = 200
MIN_MAPS = 3  # the site shows no chance below this number: TOO_LITTLE_MAPS in web/lib/prediction.ts
CALIBRATION_BINS = [0.5, 0.6, 0.7, 0.8, 1.0]


def team_id(name: str) -> str:
    """'Virtus.pro' -> 'virtus-pro'. The site has to use the same ids."""
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def map_strengths(maps: pd.DataFrame, hero_points: pd.DataFrame) -> tuple[pd.DataFrame, PlayerRatings]:
    """The strength and the draft points of both teams for every map, and the ratings after the last map."""
    strengths, ratings = replay(maps)
    maps = maps.set_index("map_uid").loc[strengths.index]
    days = maps["start"].dt.tz_localize(None).dt.normalize()
    for side in (1, 2):
        strengths[f"draft{side}"] = [draft_points(hero_points, day, heroes) for day, heroes in zip(days, maps[f"heroes{side}"])]
    return strengths.round(1), ratings


def rerun_strengths(maps: pd.DataFrame, lineups: dict[str, list]) -> dict[str, list[int]]:
    """The strength of every team if other maps had been played: the ratings again on a random draw of days.

    This is a bootstrap. In every rerun a day counts zero, one or more times. When a team's strength depends on a few
    lucky days it changes a lot between the reruns, and the likely range on the site gets wide.
    """
    day_number, days = pd.factorize(maps["start"].dt.date)
    rng = np.random.default_rng(0)
    strengths = {team: [] for team in lineups}
    for _ in range(RERUNS):
        times_drawn = np.bincount(rng.integers(len(days), size=len(days)), minlength=len(days))
        _, ratings = replay(maps.assign(times=times_drawn[day_number]))
        for team, players in lineups.items():
            strengths[team].append(round(ratings.strength(players)))
    return strengths


def team_table(data: pd.DataFrame, maps: pd.DataFrame, ratings: PlayerRatings) -> dict[str, dict]:
    """Every team that ever played a Night Shift map, as the service needs it.

    `maps` and `meetings` only count Night Shift. `strength` comes from all pro maps of the players.
    """
    night_shift = data[data["is_dlns"]]
    names = sorted(set(night_shift["team1"]) | set(night_shift["team2"]))
    lineups = {name: ratings.lineup(name) for name in names}
    reruns = rerun_strengths(maps, lineups)

    teams = {}
    for name in names:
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


def maps_in_file(data: pd.DataFrame, file_age: pd.Timedelta = FILE_AGE) -> pd.DataFrame:
    """What our file knew when a Night Shift map was played: the Night Shift maps of both teams, and how often they had met.

    One row per Night Shift map, with the map_uid as index.
    """
    night_shift = data[data["is_dlns"]]
    dates = pd.to_datetime(night_shift["datetime_utc"])
    known = {}
    for date, game in zip(dates, night_shift.itertuples()):
        in_file = night_shift[dates < date - file_age]
        has1, has2 = [(in_file["team1"] == team) | (in_file["team2"] == team) for team in (game.team1, game.team2)]
        known[game.map_uid] = has1.sum(), has2.sum(), in_file[has1 & has2]["series_uid"].nunique()
    return pd.DataFrame.from_dict(known, orient="index", columns=["maps1", "maps2", "meetings"])


def shown_on_site(data: pd.DataFrame, file_age: pd.Timedelta = FILE_AGE) -> pd.Series:
    """For every Night Shift map: would the site show a chance? True or False, with the map_uid as index.

    Only when both teams had played MIN_MAPS Night Shift maps or more at the moment that the file was made.
    """
    return maps_in_file(data, file_age)[["maps1", "maps2"]].min(axis=1) >= MIN_MAPS


def site_test(data: pd.DataFrame, strengths: pd.DataFrame) -> pd.DataFrame:
    """The final test as our site: with a file of one day old, and only the maps for which it would have shown a chance.

    Two small differences with a real file of one day old: the hero points are from the day of the map, and for a map
    without a real start time the strengths are two days older (see load_pro_maps).
    """
    def model(train, test):
        s = strengths.loc[test["map_uid"]]
        return chance(s["site1"] + s["draft1"], s["site2"] + s["draft2"])

    results = evaluation.final_test(data, model).set_index("map_uid")
    return results[shown_on_site(data)[results.index]]


def track_record(data: pd.DataFrame, strengths: pd.DataFrame, version: str) -> dict:
    """How good would the site have been on the final test (see site_test)? For GET /track-record.

    The baseline is the one on the site: the first team on the match page always wins. That is easier to beat than the
    team Elo.
    """
    results = site_test(data, strengths)
    favourite = results["p"].where(results["p"] >= 0.5, 1 - results["p"])
    favourite_won = (results["p"] >= 0.5) == (results["team1_win"] == 1)

    # our dataset shuffles team 1 and team 2: shuffle back to the order on the match page
    maps = data[data["has_draft"]].set_index("map_uid")
    first_team_won = (maps["team1_win"] == 1) != maps["swapped"]
    how_often = first_team_won[maps["datetime_utc"] < evaluation.TEST_START].mean()
    first_team_won = first_team_won[results.index]

    bins = []
    for low, high in zip(CALIBRATION_BINS, CALIBRATION_BINS[1:]):
        inside = (favourite >= low) & ((favourite < high) | (high == 1))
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
        "brier": {
            "model": round(((results["p"] - results["team1_win"]) ** 2).mean(), 4),
            "baseline": round(((how_often - first_team_won) ** 2).mean(), 4),
            "coinFlip": 0.25,
        },
        "calibration": bins,
    }


def main() -> None:
    data, maps = evaluation.load_data(), load_pro_maps()
    hero_points = load_hero_points()
    strengths, ratings = map_strengths(maps, hero_points)
    strengths.to_csv(PROCESSED / "strengths.csv")

    version = f"player-ratings-{maps['start'].max():%Y-%m-%d}"
    model = {
        "modelVersion": version,
        "trackRecord": track_record(data, strengths, version),
        "heroPoints": {str(hero): round(points, 1) for hero, points in hero_points.iloc[-1].items()},
        "teams": team_table(data, maps, ratings),
    }
    MODEL_FILE.parent.mkdir(exist_ok=True)
    MODEL_FILE.write_text(json.dumps(model, ensure_ascii=False), encoding="utf-8")
    print(f"Saved {version}: {len(model['teams'])} teams, {len(maps)} maps")


if __name__ == "__main__":
    main()
