"""What the five models of iteration 7 share: the same columns, the same fair treatment of both teams, the same test.

Every model is a file in this folder with one function `predict(train, test)`, see evaluation.py. It returns the chance
that team 1 wins for every row of `test`.

    timeline(maps)     the start and the end of every map in the real order. This keeps the future out
    load_features()    one row per map with everything we knew when the map started
    finished(...)      the maps that a model may learn from
    both_ways(x, y)    every map twice, once from each side, so a model can't prefer "team 1"
    fair_chance(...)   ask a model from both sides and take the middle, so A against B and B against A add up to 100%
    formula            our final model (iteration 5). This is what the five have to beat
    show(name, model)  the backtest of a model next to the formula

Made with the help of Claude Opus 5.6 (Anthropic, 2026).
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Callable
from functools import cache

import numpy as np
import pandas as pd

import evaluation
import player_ratings
from features import MatchHistory, PlayerGame, TeamSide
from player_ratings import FILE_AGE, PROCESSED, PlayerRatings, chance, load_pro_maps

LOG_ODDS_PER_POINT = np.log(10) / 400  # the Elo formula, written as log-odds
RATED_FROM = "2025"  # in 2024 the ratings had only just started

# Team 1 minus team 2: 0 means equal, and the sign flips when the teams change places.
DIFFERENCES = [
    "formula",  # the log-odds of our final model
    "strength", "draft",  # its two parts, in rating points
    "player1", "player2", "player3", "player4", "player5", "player6",  # best player against best player, and so on
    "experience", "least_experience",  # pro maps played before (log): the average player and the newest one
    "team_elo", "form", "head_to_head", "side",
    "hero_meta", "hero_games", "hero_win_rate",
    "kda", "souls", "damage", "win_rate",
]
# The same number for both teams.
SHARED = ["both_strength", "both_experience", "map_number"]
# Our name for a difference, and the name in features.py.
FROM_HISTORY = {"team_elo": "elo", "form": "form", "hero_meta": "hero_meta_wr", "hero_games": "team_hero_games",
                "hero_win_rate": "team_hero_wr", "kda": "player_kda", "souls": "player_nw_per_min",
                "damage": "player_dmg_per_min", "win_rate": "player_wr"}


def timeline(maps: pd.DataFrame, file_age: pd.Timedelta = pd.Timedelta(0)) -> list[tuple[pd.Timestamp, bool, tuple]]:
    """Every map twice, in the order in which it really happened: (time, learn, map).

    `learn` is False at the start of a map, when we predict, and True at the end, when we may use the result. When a map
    starts at the moment that another one ends, the learning comes first. The same rule as `replay` in player_ratings.py.
    With a `file_age` we predict that long before the start, like our site does with its file of the day before.
    """
    LEARN, PREDICT = 0, 1
    events = [(game.start - file_age, PREDICT, game) for game in maps.itertuples()]
    events += [(game.end, LEARN, game) for game in maps.itertuples()]
    return [(time, what == LEARN, game) for time, what, game in sorted(events, key=lambda event: event[:2])]


@cache
def load_features(file_age: pd.Timedelta | None = None) -> pd.DataFrame:
    """Every pro map with the columns above, `map_uid` as index. Unknown is 0: no difference that we know of.

    With a `file_age` the columns only hold what our site can know: a file that was made that long before the start, the
    last known players of both teams, and not which side they play on. One small difference with a real file: the hero
    points are from the day of the map, like in `site_test` in build_model.py. That is the same for every model.
    """
    data = evaluation.load_data().set_index("map_uid")
    strengths = pd.read_csv(PROCESSED / "strengths.csv", index_col="map_uid").loc[data.index]
    if file_age is not None:
        assert file_age == FILE_AGE, "strengths.csv only has the strengths for a file of one day old"
        strengths[["strength1", "strength2"]] = strengths[["site1", "site2"]]
    maps = load_pro_maps()
    players, before = player_table(maps, file_age).loc[data.index], history_table(maps, file_age).loc[data.index]

    x = pd.DataFrame(index=data.index)
    x["strength"] = strengths["strength1"] - strengths["strength2"]
    x["draft"] = strengths["draft1"] - strengths["draft2"]
    x["formula"] = LOG_ODDS_PER_POINT * (x["strength"] + x["draft"])
    for name in ["player1", "player2", "player3", "player4", "player5", "player6", "experience", "least_experience"]:
        x[name] = players[f"t1_{name}"] - players[f"t2_{name}"]
    for name, column in FROM_HISTORY.items():
        x[name] = before[f"diff_{column}"]
    x["head_to_head"] = before["h2h_t1_wr"] - 0.5
    x["side"] = 2 * data["t1_is_amber"] - 1 if file_age is None else 0

    x["both_strength"] = (strengths["strength1"] + strengths["strength2"]) / 2
    x["both_experience"] = players[["t1_experience", "t2_experience"]].min(axis=1)
    x["map_number"] = data["map_number"]
    return x[DIFFERENCES + SHARED].astype(float).fillna(0)


def player_table(maps: pd.DataFrame, file_age: pd.Timedelta | None = None) -> pd.DataFrame:
    """The rating of every player from best to worst, and how much they have played, when a map starts.

    A team without known players only has one rating, for the team name, and that rating then counts for all six.
    """
    ratings, rows = PlayerRatings(), {}
    for _, learn, game in timeline(maps, file_age or pd.Timedelta(0)):
        only_names = file_age is not None and not learn
        players1 = ratings.lineup(game.team1) if only_names or not game.players1 else game.players1
        players2 = ratings.lineup(game.team2) if only_names or not game.players2 else game.players2
        if learn:
            ratings.learn(*((players1, players2) if game.team1_win else (players2, players1)))
            ratings.last_lineup[game.team1], ratings.last_lineup[game.team2] = players1, players2
            continue
        row = {}
        for side, players in (("t1", players1), ("t2", players2)):
            best_first = sorted((ratings.rating[player] for player in players), reverse=True)
            played = np.log1p([ratings.maps[player] for player in players])
            for place in range(6):
                row[f"{side}_player{place + 1}"] = best_first[min(place, len(best_first) - 1)]
            row[f"{side}_experience"], row[f"{side}_least_experience"] = played.mean(), played.min()
        rows[game.map_uid] = row
    return pd.DataFrame.from_dict(rows, orient="index")


def history_table(maps: pd.DataFrame, file_age: pd.Timedelta | None = None) -> pd.DataFrame:
    """The columns that Colin's `MatchHistory` works out for model_dataset.csv, but on the real timeline.

    model_dataset.csv follows the times on Liquipedia and learns every result at once. For about 3 in 100 maps it then
    already knows the result of a map that had not ended yet.
    """
    history, statistics, rows = MatchHistory(), player_statistics(), {}
    for time, learn, game in timeline(maps, file_age or pd.Timedelta(0)):
        only_names = file_age is not None and not learn  # without players MatchHistory takes the last known ones
        side1 = TeamSide(game.team1, game.heroes1, [] if only_names else game.players1 or [])
        side2 = TeamSide(game.team2, game.heroes2, [] if only_names else game.players2 or [])
        if learn:
            history.update(side1, side2, time, game.team1_win, statistics.get(game.map_uid))
        else:
            rows[game.map_uid] = history.features(side1, side2, time)
    return pd.DataFrame.from_dict(rows, orient="index")


def player_statistics() -> dict[str, dict[int, PlayerGame]]:
    """For every map how its players did, worked out in the same way as in build_dataset.py."""
    games = defaultdict(dict)
    for p in pd.read_csv(player_ratings.PROCESSED / "map_players.csv").itertuples():
        minutes = max(p.duration_s / 60, 1)
        games[p.map_uid][p.account_id] = PlayerGame(p.won, (p.kills + p.assists) / max(p.deaths, 1),
                                                    p.net_worth / minutes, p.player_damage / minutes)
    return games


def usable(train: pd.DataFrame) -> pd.DataFrame:
    """The maps that are worth learning from: with a known draft, and from after the ratings had settled."""
    return train[train["has_draft"] & (train["datetime_utc"] >= RATED_FROM)]


def finished(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None) -> pd.DataFrame:
    """The maps of `train` that had ended when the first map of `test` started, or `file_age` before that.

    Almost all of them had. But when we don't know the real time of a map, we stay two days away from the time on
    Liquipedia (see `load_pro_maps`), and then the last days of `train` are not over yet.
    """
    times = load_pro_maps().set_index("map_uid")
    first_moment = times.loc[test["map_uid"], "start"].min() - (file_age or pd.Timedelta(0))
    return train[(times.loc[train["map_uid"], "end"] < first_moment).to_numpy()]


def swap(x: pd.DataFrame) -> pd.DataFrame:
    """The same maps with team 1 and team 2 changed places."""
    return x.assign(**{name: -x[name] for name in DIFFERENCES if name in x})


def both_ways(x: pd.DataFrame, y: pd.Series) -> tuple[pd.DataFrame, np.ndarray]:
    """Every map twice, once from each side. Rows i and i + len(x) are the same map: keep them in the same fold."""
    return pd.concat([x, swap(x)], ignore_index=True), np.concatenate([y, 1 - y])


def fair_chance(chance_of: Callable[[pd.DataFrame], np.ndarray], x: pd.DataFrame) -> np.ndarray:
    """The chance that team 1 wins, the middle of asking it from both sides."""
    return (chance_of(x) + 1 - chance_of(swap(x))) / 2


def formula(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None) -> np.ndarray:
    """Our final model of iteration 5: player ratings plus the draft."""
    x = load_features(file_age).loc[test["map_uid"]]
    return chance(x["strength"] + x["draft"], 0).to_numpy()


def show(name: str, predict: evaluation.Model) -> pd.DataFrame:
    """The backtest of a model next to the formula. Returns the predictions for all 1098 pro maps in the backtest.

    We choose on Night Shift. The other pro maps are there to see if a difference is real: more maps, less luck.
    """
    data = evaluation.load_data()
    new, old = (evaluation.backtest(data, model, all_pro_maps=True) for model in (predict, formula))
    evaluation.report(f"{name}, Night Shift", new[new["is_dlns"]], old[old["is_dlns"]])
    evaluation.report(f"{name}, all pro maps", new, old)
    return new
