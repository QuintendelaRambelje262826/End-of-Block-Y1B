"""Model: a support vector machine (SVM) with a smooth kernel, and its score turned into a chance.

The idea: draw every old map as a point, with the difference between the two teams as its place. An SVM looks for the
border between "team 1 won" and "team 2 won" that stays as far as possible from the points on both sides. With the RBF
kernel every old map pushes on its own surroundings, and that push fades away smoothly with the distance. So the border
may bend, but the score has no steps. The trees of iteration 6 do have steps, and that made them worse.

We only use two columns:
    formula       the log-odds of our final model: player ratings plus the draft
    experience    how many more pro maps the players of team 1 have played (as a logarithm). When the ratings are
                  equal, the SVM gives the team with more experience the better chance
More columns did not help. For an SVM all columns count equally in the distance, so weak columns hide the good ones.

An SVM gives a score, not a chance. Three things make it a fair chance:
    1. Temperature scaling: chance = 1 / (1 + exp(-score / temperature)). It is Platt scaling without the intercept, so
       a score of 0 stays 50%.
    2. The temperature comes from maps that the SVM did not learn from. We make five SVMs, and each one skips another
       fifth of the maps. The maps of one series, and both copies of a map, are always skipped together. The answer is
       the average of the five.
    3. Only the newest maps set the temperature. In the first half of 2025 the ratings were still settling, and a
       favourite lost more often than now. With those maps in it, the chances stay too close to 50%.

Why these settings: a wide bump (small gamma) and a loose border (small C) keep the score almost straight. With a narrow
bump, or a strict border, the score goes flat for big favourites and their chance gets much too low.

Sources, read on 30 December 2026:
    the SVM, C and gamma    https://scikit-learn.org/stable/modules/svm.html
    the calibration         https://scikit-learn.org/stable/modules/calibration.html
    Platt scaling           Lin, Lin and Weng, "A Note on Platt's Probabilistic Outputs for Support Vector Machines",
                            https://www.csie.ntu.edu.tw/~cjlin/papers/plattprob.pdf
    temperature scaling     Guo and others (2017), "On Calibration of Modern Neural Networks",
                            https://arxiv.org/abs/1706.04599

Run from the project folder:  uv run python src/models/support_vector_machine.py

Made with the help of Claude Opus 5.6 (Anthropic, 2026).
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

sys.path.insert(0, str(Path(__file__).parents[1]))  # src/, so that you can also run this file on its own

from models.common import both_ways, fair_chance, finished, load_features, show, usable

COLUMNS = ["formula", "experience"]
C = 0.01  # small: one surprising result may hardly move the border
GAMMA = 0.05  # small: a map that is 3.7 standard deviations away still counts for half
FOLDS = 5
NEWEST = 600  # maps that set the temperature, 5 to 11 months of play. 200 and 400 score almost the same


def folds(train: pd.DataFrame) -> list[tuple[np.ndarray, np.ndarray]]:
    """Five times: the rows of `both_ways` to fit an SVM on, and the rows that set its temperature."""
    series = np.tile(train["series_uid"], 2)
    newest = np.tile(np.arange(len(train)) >= len(train) - NEWEST, 2)  # `train` starts with the oldest map
    splits = GroupKFold(FOLDS).split(series, groups=series)
    return [(fit, skipped[newest[skipped]]) for fit, skipped in splits]


def predict(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None, c: float = C,
            gamma: float = GAMMA) -> np.ndarray:
    """The chance that team 1 wins for every row of `test`."""
    x = load_features(file_age)[COLUMNS]
    train = finished(usable(train), test, file_age)
    twice, won = both_ways(x.loc[train["map_uid"]], train["team1_win"])

    # in `twice` the average difference is exactly 0, so the scaler doesn't move the 0
    machine = make_pipeline(StandardScaler(), SVC(C=c, gamma=gamma))
    model = CalibratedClassifierCV(machine, method="temperature", cv=folds(train), ensemble=True).fit(twice, won)
    return fair_chance(lambda maps: model.predict_proba(maps)[:, 1], x.loc[test["map_uid"]])


if __name__ == "__main__":
    show("support_vector_machine", predict)
