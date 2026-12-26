"""Shared test setup: every iteration is scored with these functions, so the results can be compared.

A model is one function: `predict(train, test)` returns the chance that team 1 wins for every row of `test`.

    backtest(data, predict)     to CHOOSE. The 340 Night Shift maps from October 2025 to August 2026, month by month.
                                `train` holds the maps from before that month.
    final_test(data, predict)   to REPORT. The 166 Night Shift maps from 1 September 2026 on, `train` holds the maps
                                from before that day. Run it once per iteration, when all choices are made.

A machine learning model learns from `train`. The Elo ratings don't use it: they learn from every map that has ended,
also during the test months. That is fair too, because a map is only predicted with maps that ended before it started.
(The team Elo uses the dates on Liquipedia. A few are wrong, so for 5 of the 506 test maps it already knew a later result.)

Why two? 166 maps is a small test. A model that is right 65% of the time can easily score 58% or 72% on it, so
trying many ideas and keeping the best test score mostly keeps luck.
"""

from __future__ import annotations

from collections.abc import Callable

import numpy as np
import pandas as pd

from http_client import PROJECT_DIR

DATASET = PROJECT_DIR / "data" / "processed" / "model_dataset.csv"
TEST_START = "2026-09-01"
BACKTEST_MONTHS = ["2025-10", "2025-11", "2025-12", "2026-01", "2026-02", "2026-03",
                   "2026-04", "2026-05", "2026-06", "2026-07", "2026-08"]

# the shape of a model: a function that gets (train maps, test maps) and returns one chance per test map
Model = Callable[[pd.DataFrame, pd.DataFrame], np.ndarray]


def load_data() -> pd.DataFrame:
    """All pro maps, oldest first. Dates are text like '2026-10-14T20:30', comparing them as text works."""
    return pd.read_csv(DATASET)


def _predict(predict: Model, train: pd.DataFrame, test: pd.DataFrame) -> pd.DataFrame:
    """The test maps with the model's chance `p`."""
    # take the answer away before the model sees the test maps, so it can never peek by accident
    chance = np.asarray(predict(train, test.drop(columns="team1_win")), dtype=float)
    # keep the columns that the scores need. series_uid is there because `compare` draws whole series
    return test[["map_uid", "series_uid", "datetime_utc", "is_dlns", "team1_win"]].assign(p=chance)


def _night_shift(maps: pd.DataFrame) -> pd.DataFrame:
    """The maps we are scored on: Night Shift maps with a known draft."""
    return maps[maps["is_dlns"] & maps["has_draft"]]


def backtest(data: pd.DataFrame, predict: Model, all_pro_maps: bool = False) -> pd.DataFrame:
    """Walk forward through time: for every month, `train` is everything before it and `test` is that month.

    `all_pro_maps=True` scores every pro map with a draft (1098 maps) instead of only Night Shift.
    """
    results = []
    for month in BACKTEST_MONTHS:
        # '2026-03-14T20:30' is smaller than '2026-04', so this is everything from before the month
        train = data[data["datetime_utc"] < month]
        # only maps with a known draft, because the heroes are part of the input of some models
        test = data[data["datetime_utc"].str.startswith(month) & data["has_draft"]]
        results.append(_predict(predict, train, test if all_pro_maps else _night_shift(test)))
    return pd.concat(results)


def final_test(data: pd.DataFrame, predict: Model) -> pd.DataFrame:
    """The split from the README: train before 1 September 2026, test on the Night Shift maps from then on."""
    train = data[data["datetime_utc"] < TEST_START]
    test = data[data["datetime_utc"] >= TEST_START]
    return _predict(predict, train, _night_shift(test))


def log_loss_per_map(results: pd.DataFrame) -> pd.Series:
    """Low when the winner got a high chance. Always saying 50% gives 0.693."""
    # p is about team 1, so when team 2 won the winner had a chance of 1 - p
    chance_of_winner = results["p"].where(results["team1_win"] == 1, 1 - results["p"])
    # clip: a chance of exactly 0 for the winner would give an infinite log loss
    return -np.log(chance_of_winner.clip(1e-6, 1))


def scores(results: pd.DataFrame) -> dict[str, float]:
    """The scores of a model. Accuracy only counts who was the favourite, the other two also how sure the model was."""
    right = (results["p"] > 0.5) == (results["team1_win"] == 1)
    return {
        "maps": len(results),
        "accuracy": right.mean(),
        "log_loss": log_loss_per_map(results).mean(),
        # brier score: the average squared distance between the chance and what happened (0 or 1). Lower is better
        "brier": ((results["p"] - results["team1_win"]) ** 2).mean(),
    }


def compare(new: pd.DataFrame, old: pd.DataFrame, rounds: int = 5000) -> dict[str, float]:
    """Is `new` really better than `old`, or is it luck? Both must hold the same maps.

    Bootstrap: draw as many series as there are, with replacement, and see how the log loss difference changes.
    Whole series, because the maps of one series are not independent. When the 95% range `low` to `high` stays
    below 0, the new model is better and luck is an unlikely explanation.
    """
    # per map: below 0 means that the new model did better on this map
    difference = log_loss_per_map(new) - log_loss_per_map(old)
    # one row per series: the sum of the differences and the number of maps
    series = difference.groupby(new["series_uid"]).agg(["sum", "count"]).to_numpy()
    rng = np.random.default_rng(0)  # the fixed seed 0 makes sure that everyone gets the same range
    averages = []
    for _ in range(rounds):
        drawn = series[rng.integers(0, len(series), size=len(series))]  # some series twice, others not at all
        averages.append(drawn[:, 0].sum() / drawn[:, 1].sum())  # the average difference per map in this round
    low, high = np.percentile(averages, [2.5, 97.5])  # the borders of the middle 95%
    return {"difference": difference.mean(), "low": low, "high": high}


def report(name: str, results: pd.DataFrame, baseline: pd.DataFrame | None = None) -> None:
    """Print one line for the iteration log. With a baseline it also says how much the log loss changes (see `compare`)."""
    s = scores(results)
    line = f"{name:<32} accuracy {s['accuracy']:.1%} | log loss {s['log_loss']:.3f} | brier {s['brier']:.3f}"
    if baseline is not None:
        c = compare(results, baseline)
        line += f" | vs baseline {c['difference']:+.3f} (95%: {c['low']:+.3f} to {c['high']:+.3f})"
    print(line)
