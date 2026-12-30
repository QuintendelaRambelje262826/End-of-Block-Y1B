"""A random forest: 300 decision trees that each see other maps and other columns, and give one chance together.

A decision tree asks questions like "is the strength difference above 60?" until a small group of similar old maps is
left. The chance is the share of that group that team 1 won. One tree is very unsure, the average of 300 is much better.
Our formula is only one of the 25 columns, so the forest gives its own chance.

Iteration 6 already tried a forest. It lost, because trees cut the strength difference into steps while the real chance
goes up smoothly, and because there are few maps to learn from. What is different here:

    both sides        Every map counts twice, once from each side. The forest learns that it doesn't matter which team
                      is called team 1.
    more maps         Also the maps without a known draft. We do know the ratings and who won, and a draft moves the
                      chance only a little.
    half the rows     The two copies of a map are not two maps. With the usual number of draws a tree would see 86% of
                      the maps, so the trees would look alike. With half of that it is 63%, as in a normal forest.
    stronger is better    When a rating or the draft gets better and the rest stays the same, the chance can't go down.
                      The trees don't have to find that out, and a few lucky wins can't bend the curve the wrong way.
    other columns     Iteration 6 also tried a forest with 58 columns, one per hero among them, and that was worse. Here
                      the heroes are out and the ratings of the six players are in. The formula, the strength and those
                      ratings say almost the same. Every tree cuts them in other places, and the average of many small
                      steps is closer to a smooth curve.

We also tried ExtraTrees, which cut at random places. That gives smoother curves (Geurts and others), but the scores
were not better, so we kept the normal forest.

Sources:
    Breiman (2001), Random Forests: the method, and why the trees should not look alike
        https://doi.org/10.1023/A:1010933404324
    Malley and others (2012), Probability Machines: the share of wins in the leaves is a real chance when leaves are
    big. They use at least 10% of the maps per leaf. Ours are smaller, because that was as good on the backtest
        https://pmc.ncbi.nlm.nih.gov/articles/PMC3250568/
    Geurts, Ernst and Wehenkel (2006), Extremely randomized trees
        https://doi.org/10.1007/s10994-006-6226-1
    scikit-learn, RandomForestClassifier: `monotonic_cst` is the rule that stronger is better
        https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.RandomForestClassifier.html

Run from the project folder:  uv run python src/models/random_forest.py

Made with the help of Claude Opus 5.6 (Anthropic, 2026).
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier

sys.path.append(str(Path(__file__).parents[1]))  # so that this file can also be run on its own
from models.common import RATED_FROM, both_ways, fair_chance, finished, load_features, show

TREES = 300  # with 1000 trees the backtest stays the same and takes three times as long
ROWS_PER_LEAF = 25  # a chance from fewer rows is mostly luck. The same as in iteration 6: 50 and 100 were not better
SHARE_OF_ROWS = 0.5  # as many draws as there are real maps, because every map is in the table twice
SEED = 0

# When one of these goes up for team 1, the chance of team 1 can't go down.
STRONGER_IS_BETTER = ["formula", "strength", "draft", "player1", "player2", "player3", "player4", "player5", "player6"]


def fit_forest(train: pd.DataFrame, x: pd.DataFrame, rows_per_leaf: int = ROWS_PER_LEAF, share_of_rows: float = SHARE_OF_ROWS,
               columns_per_split: float | str = "sqrt", trees: int = TREES) -> RandomForestClassifier:
    """Learn from every map in `train`, seen from both sides. `x` has the columns of all maps."""
    x, won = both_ways(x.loc[train["map_uid"]], train["team1_win"])
    forest = RandomForestClassifier(
        n_estimators=trees,
        min_samples_leaf=rows_per_leaf,
        max_samples=share_of_rows,
        max_features=columns_per_split,
        monotonic_cst=[int(name in STRONGER_IS_BETTER) for name in x.columns],  # 1: only up, 0: no rule
        random_state=SEED,
        n_jobs=1,
    )
    return forest.fit(x, won)


def predict(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None,
            **settings: float | str) -> np.ndarray:
    """The chance that team 1 wins, for every row of `test`. `settings` go to `fit_forest`, to try other ones."""
    x = load_features(file_age)
    known = finished(train[train["datetime_utc"] >= RATED_FROM], test, file_age)
    forest = fit_forest(known, x, **settings)
    return fair_chance(lambda maps: forest.predict_proba(maps)[:, 1], x.loc[test["map_uid"]])


if __name__ == "__main__":
    show("random_forest", predict)
