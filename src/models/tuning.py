"""Choosing settings and combining models without looking into the future.

Normal k-fold cuts the maps in random parts and tests every part with a model that learned from the others. Then a map of
January is predicted by a model that has seen March, and by the other maps of the same series. So here the folds are
months, in the order in which they were played:

    fold 1    learn from everything before April 2025     test on April 2025
    fold 2    learn from everything before May 2025       test on May 2025
    ...
    fold 16   learn from everything before August 2026    test on August 2026
    final     learn from everything before September 2026    test on everything from then on

scikit-learn has the same idea in `TimeSeriesSplit`. We use months, because the backtest does too.

    walk_forward(...)    the chances of one model with one group of settings, for every fold
    choose(...)          for every fold the settings that were best in the folds BEFORE it
    stack(...)           for every fold the best weights to add up models, learned from the folds BEFORE it

So the settings for October 2025 come from April to September 2025, and the score of October is an honest score. With
one choice for the whole backtest, the choice would already know the answers ("nested" cross-validation solves that).
(On the last evening of a month a few results came in after the first chance of the next month was made. That is so for 18
of the 586 maps, and it changes the log loss by less than 0.0001.)

Sources:
    Cawley and Talbot (2010), On Over-fitting in Model Selection and Subsequent Selection Bias in Performance Evaluation:
    why the choice of the settings must not see the test maps    https://jmlr.org/papers/v11/cawley10a.html
    Bergstra and Bengio (2012), Random Search for Hyper-Parameter Optimization: random settings find a good group faster
    than a full grid    https://jmlr.org/papers/v13/bergstra12a.html
    Wolpert (1992), Stacked Generalization: learn how to add up models from predictions for maps they had not seen
    https://doi.org/10.1016/S0893-6080(05)80023-1
    scikit-learn, Cross-validation of time series data
    https://scikit-learn.org/stable/modules/cross_validation.html#time-series-split

Made with the help of Claude Opus 5.6 (Anthropic, 2026).
"""

from __future__ import annotations

from collections.abc import Callable

import numpy as np
import pandas as pd
from scipy.optimize import minimize

import evaluation

FIRST_FOLD = "2025-04"  # from 2025 on the ratings are settled, and a model needs a few hundred maps to learn from
FEWEST_MAPS = 3  # the site shows a chance when both teams have played 3 maps or more
KEEP_EQUAL = 20  # how strongly the weights are pulled to the plain average, counted in maps


def log_odds(chance: np.ndarray) -> np.ndarray:
    return np.log(chance / (1 - chance))


def to_chance(log_odds: np.ndarray) -> np.ndarray:
    return 1 / (1 + np.exp(-log_odds))


def log_loss(log_odds: np.ndarray, won: np.ndarray) -> np.ndarray:
    """The log loss of every map. `log_odds` may have a row per map, or a row per map and a column per model."""
    sign = np.where(won == 1, -1, 1)
    return np.logaddexp(0, (sign * log_odds.T).T)


def folds(maps: pd.DataFrame) -> np.ndarray:
    """The fold of every map: its month, and the first month of the final test for all maps from then on."""
    months = maps["datetime_utc"].str[:7].to_numpy(str)
    return np.where(months < evaluation.TEST_START[:7], months, evaluation.TEST_START[:7])


def walk_forward(data: pd.DataFrame, test: pd.DataFrame, predict: evaluation.Model) -> pd.Series:
    """The log-odds for every map in `test`, fold by fold, by a model that learned from everything before that fold."""
    chances = []
    for fold, maps in test.groupby(folds(test)):
        train = data[data["datetime_utc"] < fold]
        chances.append(pd.Series(predict(train, maps.drop(columns="team1_win")), index=maps["map_uid"]))
    return log_odds(pd.concat(chances)).loc[test["map_uid"]]


def by_fold(folds: np.ndarray, scored: list[str], answer: Callable[[np.ndarray, np.ndarray], np.ndarray]) -> np.ndarray:
    """Ask `answer(earlier, now)` for every fold in `scored`. The rest stays unknown."""
    result = np.full(len(folds), np.nan)
    for fold in scored:
        now = folds == fold
        if now.any():
            result[now] = answer(folds < fold, now)
    return result


def choose(tried: pd.DataFrame, won: np.ndarray, folds: np.ndarray, scored: list[str]) -> np.ndarray:
    """`tried` has a column of log-odds per group of settings. Every fold gets the column that was best before it."""
    losses, tried = log_loss(tried.to_numpy(), won), tried.to_numpy()
    return by_fold(folds, scored, lambda earlier, now: tried[now, losses[earlier].mean(axis=0).argmin()])


def learn_weights(models: np.ndarray, won: np.ndarray) -> np.ndarray:
    """How much every model (column) counts. The weights can't be negative, and don't have to add up to 1.

    Together less than 1 means that the models are too sure. With few maps the weights stay close to the plain average.
    """
    equal = np.full(models.shape[1], 1 / models.shape[1])

    def loss(weights: np.ndarray) -> float:
        return log_loss(models @ weights, won).sum() + KEEP_EQUAL * ((weights - equal) ** 2).sum()

    return minimize(loss, equal, bounds=[(0, None)] * len(equal), method="L-BFGS-B").x


def stack(models: pd.DataFrame, won: np.ndarray, folds: np.ndarray, scored: list[str]) -> np.ndarray:
    """`models` has a column of log-odds per model. Every fold is added up with the weights learned before it."""
    models = models.to_numpy()
    return by_fold(folds, scored, lambda earlier, now: models[now] @ learn_weights(models[earlier], won[earlier]))
