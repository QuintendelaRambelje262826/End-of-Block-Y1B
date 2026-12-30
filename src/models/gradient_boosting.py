"""Gradient boosting that starts from our formula and only learns corrections.

The idea: boosting adds up many small decision trees. Every new tree looks at the mistake that is still left (did
team 1 win, minus the chance we gave it) and moves the chance a little in the right direction. Normally that starts at
50%, so the trees first have to find out by themselves that a stronger team wins more often.

    normal boosting      50%          + trees
    this model           the formula  + trees     (added up as log-odds, then turned into a chance)

The boosting of iteration 6 started at 50%. Trees cut the difference in strength into steps, while the real chance goes
up smoothly. The formula is already smooth, so here the trees don't have to repeat it. They don't even see the strength
of the teams: with everything else equal, a stronger team can never get a lower chance. What they do see is what the
formula doesn't know: how the players played in their last pro maps, and how much they have played.

Why these settings: with only 700 to 1700 maps to learn from, the trees have to be careful. They are small, with many
maps in every leaf. Every tree only counts for a tenth and learns from a random half of the maps. The number of trees
is fixed. Choosing it with the newest part of the training maps gave another number almost every month, and was not
better.

Sources:
* Friedman (2001), Greedy Function Approximation: A Gradient Boosting Machine. Trees that learn what is still wrong.
  https://doi.org/10.1214/aos/1013203451
* scikit-learn, Gradient-boosted trees. The first prediction (`init`), small steps, and a random half of the maps.
  https://scikit-learn.org/stable/modules/ensemble.html#gradient-boosted-trees

Made with the help of Claude Opus 5.6 (Anthropic, 2026).
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.tree import DecisionTreeRegressor

sys.path.append(str(Path(__file__).parents[1]))  # the folder src, so that this file also runs on its own

from models.common import both_ways, fair_chance, finished, load_features, show, usable

# What the trees see. The first four are about the last 15 pro maps of the players.
COLUMNS = ["kda", "souls", "damage", "win_rate", "experience", "least_experience", "both_experience"]

TREES = 100
STEP = 0.1  # how much every tree counts. Small steps: no single tree can do much harm
DEPTH = 2  # two questions per tree, such as "do they do more damage?" and then "do we know both teams well?"
MIN_LEAF = 100  # rows. Every map is in there twice, once from each side
SEED = 0
LOWEST, HIGHEST = 0.001, 0.999  # we are never completely sure


def to_chance(log_odds: np.ndarray) -> np.ndarray:
    return 1 / (1 + np.exp(-log_odds))


def learn_corrections(x: pd.DataFrame, won: np.ndarray, trees: int = TREES, step: float = STEP, depth: int = DEPTH,
                      min_leaf: int = MIN_LEAF) -> list[DecisionTreeRegressor]:
    """Boosting: every tree learns the mistake that the formula and the trees before it still make."""
    columns, log_odds = x[COLUMNS].to_numpy(), x["formula"].to_numpy()
    maps = len(x) // 2  # rows i and i + maps are the same map from both sides, so we draw them together
    rng = np.random.default_rng(SEED)
    fitted = []
    for _ in range(trees):
        drawn = rng.permutation(maps)[: maps // 2]
        rows = np.concatenate([drawn, drawn + maps])
        mistake = won - to_chance(log_odds)
        tree = DecisionTreeRegressor(max_depth=depth, min_samples_leaf=min_leaf, random_state=SEED)
        fitted.append(tree.fit(columns[rows], mistake[rows]))
        log_odds = log_odds + step * tree.predict(columns)
    return fitted


def corrections(trees: list[DecisionTreeRegressor], x: pd.DataFrame, step: float = STEP) -> np.ndarray:
    """What the trees together add to the log-odds of the formula."""
    return step * sum(tree.predict(x[COLUMNS].to_numpy()) for tree in trees)


def predict(train: pd.DataFrame, test: pd.DataFrame, file_age: pd.Timedelta | None = None, step: float = STEP,
            **settings: int) -> np.ndarray:
    """The chance that team 1 wins: the formula, corrected by trees that learned from the maps in `train`.

    `step` and `settings` go to `learn_corrections`, to try other ones.
    """
    x, known = load_features(file_age), finished(usable(train), test, file_age)
    trees = learn_corrections(*both_ways(x.loc[known["map_uid"]], known["team1_win"]), step=step, **settings)
    chance = fair_chance(lambda maps: to_chance(maps["formula"].to_numpy() + corrections(trees, maps, step)),
                         x.loc[test["map_uid"]])
    return chance.clip(LOWEST, HIGHEST)


if __name__ == "__main__":
    show("gradient_boosting", predict)
