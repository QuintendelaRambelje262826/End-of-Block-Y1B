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

Model = Callable[[pd.DataFrame, pd.DataFrame], np.ndarray]


def load_data() -> pd.DataFrame:
    """All pro maps, oldest first. Dates are text like '2026-10-14T20:30', comparing them as text works."""
    return pd.read_csv(DATASET)


def _predict(predict: Model, train: pd.DataFrame, test: pd.DataFrame) -> pd.DataFrame:
    """The test maps with the model's chance `p`. The model never sees who won."""
    chance = np.asarray(predict(train, test.drop(columns="team1_win")), dtype=float)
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
        train = data[data["datetime_utc"] < month]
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
    chance_of_winner = results["p"].where(results["team1_win"] == 1, 1 - results["p"])
    return -np.log(chance_of_winner.clip(1e-6, 1))  # a chance of exactly 0 would give an infinite log loss


def scores(results: pd.DataFrame) -> dict[str, float]:
    """The scores of a model. Accuracy only counts who was the favourite, the other two also how sure the model was.

    Brier score: the average squared distance between the chance and what happened (0 or 1). Lower is better.
    """
    right = (results["p"] > 0.5) == (results["team1_win"] == 1)
    return {
        "maps": len(results),
        "accuracy": right.mean(),
        "log_loss": log_loss_per_map(results).mean(),
        "brier": ((results["p"] - results["team1_win"]) ** 2).mean(),
    }


def compare(new: pd.DataFrame, old: pd.DataFrame, rounds: int = 5000) -> dict[str, float]:
    """Is `new` really better than `old`, or is it luck? Both must hold the same maps.

    Bootstrap: draw as many series as there are, with replacement, and see how the log loss difference changes.
    Whole series, because the maps of one series are not independent. When the 95% range `low` to `high` stays
    below 0, the new model is better and luck is an unlikely explanation.
    """
    difference = log_loss_per_map(new) - log_loss_per_map(old)
    series = difference.groupby(new["series_uid"]).agg(["sum", "count"]).to_numpy()
    rng = np.random.default_rng(0)
    averages = []
    for _ in range(rounds):
        drawn = series[rng.integers(0, len(series), size=len(series))]
        averages.append(drawn[:, 0].sum() / drawn[:, 1].sum())
    low, high = np.percentile(averages, [2.5, 97.5])
    return {"difference": difference.mean(), "low": low, "high": high}


def report(name: str, results: pd.DataFrame, baseline: pd.DataFrame | None = None) -> None:
    """Print one line for the iteration log. With a baseline it also says how much the log loss changes (see `compare`)."""
    s = scores(results)
    line = f"{name:<32} accuracy {s['accuracy']:.1%} | log loss {s['log_loss']:.3f} | brier {s['brier']:.3f}"
    if baseline is not None:
        c = compare(results, baseline)
        line += f" | vs baseline {c['difference']:+.3f} (95%: {c['low']:+.3f} to {c['high']:+.3f})"
    print(line)
