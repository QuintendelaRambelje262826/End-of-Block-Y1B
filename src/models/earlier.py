"""The models that the team made before iteration 7, in the situation of our site. So that everybody's model takes part.

    team_elo               iteration 0    an Elo rating per team name, the baseline
    logistic_regression    iteration 1    Colin: 58 columns with team, draft, player and hero numbers
    player_elo             iteration 2    Angel: a plain Elo rating per player
    rating_rules           iteration 4    Angel: better rules for the ratings, without the draft
    rating_regression      iteration 6    Angel: learn how much the ratings and the draft count

The formula of iteration 5, by Angel, is in common.py: it is the model on our site. Iteration 3 needs the private games, and
those are not in Git on purpose. The trees of iteration 6 are not here either: iteration 7 has better versions of them.

With a `file_age` every model only knows what our site can know, see common.py. The site also doesn't know which team will
be Amber, so the logistic regression goes without that column.

Made with the help of Claude Opus 5.6 (Anthropic, 2026).
"""

from __future__ import annotations

from functools import cache

import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, TimeSeriesSplit
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import StandardScaler

import evaluation
from models.common import finished, history_table, load_features, usable
from player_ratings import PLAIN_ELO, chance, load_pro_maps, replay

NUMBERS = ["diff_elo", "elo_win_prob", "diff_form", "diff_maps_played", "h2h_maps", "h2h_t1_wr", "diff_hero_meta_wr",
           "diff_team_hero_games", "diff_team_hero_wr", "diff_player_kda", "diff_player_nw_per_min",
           "diff_player_dmg_per_min", "diff_player_wr"]


@cache
def colins_columns(file_age: pd.Timedelta | None = None) -> pd.DataFrame:
    """The columns of iteration 1 for every map: the numbers, and per hero +1 for a pick of team 1 and -1 for team 2."""
    data = evaluation.load_data().set_index("map_uid")
    heroes = [column for column in data if column.startswith("hero_")]
    return history_table(load_pro_maps(), file_age).loc[data.index, NUMBERS].join(data[heroes]).astype(float)


def from_the_other_side(x: pd.DataFrame) -> pd.DataFrame:
    flipped = -x
    flipped["h2h_maps"] = x["h2h_maps"]
    for column in ("elo_win_prob", "h2h_t1_wr"):
        flipped[column] = 1 - x[column]
    return flipped


def tune(pipe: Pipeline, x: pd.DataFrame, won: pd.Series, alphas: list[float]) -> GridSearchCV:
    """Choose how careful the regression is with folds in the order of time, like the notebooks do."""
    search = GridSearchCV(pipe, {"logisticregression__alpha": alphas}, cv=TimeSeriesSplit(5),
                          scoring="neg_log_loss")
    return search.fit(x, won)


def team_elo(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None) -> np.ndarray:
    return chance(load_features(file_age).loc[test["map_uid"], "team_elo"], 0).to_numpy()


def logistic_regression(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None) -> np.ndarray:
    x = colins_columns(file_age)
    known = finished(train[train["has_draft"]], test, file_age)
    pipe = make_pipeline(SimpleImputer(strategy="median", keep_empty_features=True), StandardScaler(),
                         LogisticRegression(max_iter=5000))
    model = tune(pipe, x.loc[known["map_uid"]], known["team1_win"], [1, 3, 10, 30, 100, 300, 1000])
    asked = x.loc[test["map_uid"]]
    # the middle of both sides, like `map_win_probability` in predictor.py
    return (model.predict_proba(asked)[:, 1] + model.predict_proba(from_the_other_side(asked))[:, 0]) / 2


@cache
def ratings_only(file_age: pd.Timedelta | None = None, plain: bool = False) -> pd.Series:
    """The chance for every map from only the player ratings."""
    strengths, _ = replay(load_pro_maps(), **({"file_age": file_age} if file_age else {}), **(PLAIN_ELO if plain else {}))
    kind = "strength" if file_age is None else "site"
    return chance(strengths[f"{kind}1"], strengths[f"{kind}2"])


def player_elo(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None) -> np.ndarray:
    return ratings_only(file_age, plain=True).loc[test["map_uid"]].to_numpy()


def rating_rules(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None) -> np.ndarray:
    return ratings_only(file_age).loc[test["map_uid"]].to_numpy()


def rating_regression(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None) -> np.ndarray:
    x = load_features(file_age)[["strength", "draft"]]
    known = finished(usable(train), test, file_age)
    pipe = make_pipeline(StandardScaler(with_mean=False), LogisticRegression(fit_intercept=False))
    model = tune(pipe, x.loc[known["map_uid"]], known["team1_win"], [1, 10, 100, 1000])
    return model.predict_proba(x.loc[test["map_uid"]])[:, 1]


EARLIER = {model.__name__: model for model in (team_elo, logistic_regression, player_elo, rating_rules, rating_regression)}
