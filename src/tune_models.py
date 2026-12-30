"""Iteration 8: which model is the best for our SITE? Try settings, combine models, and compare everything fairly.

Our site knows less than the tests of iteration 7. It only gets the names of the teams, so it uses the last known players,
and it works with a file of the day before (`FILE_AGE`). Here every model learns and predicts in exactly that situation.

    1. Every model of iteration 7 with other settings (GRIDS). The folds are months, see models/tuning.py.
    2. "tuned": every month uses the settings that were best in the months before it.
    3. The earlier models of Colin and Angel, see models/earlier.py. The formula is also Angel's, from iteration 5.
    4. Combinations: the plain average of the log-odds, and "stacked" with learned weights. Of the formula with the five
       models of iteration 7, and of only the three rating systems (RATINGS). Those three give every team ONE strength,
       so the site can use them as it is.

    uv run --group experiments python src/tune_models.py            the backtest, to choose with
    uv run --group experiments python src/tune_models.py --final    also the maps from September 2026 on

How we choose, written down and committed before the final test. The champion is the formula of iteration 5, the best of the
earlier models. There is one challenger: the plain average of the three rating systems. It is the simplest of the three
combinations that the site can use, and they score about the same on the backtest. It only takes the place of the formula
when all of this is true:

    1. Over all maps like our site, backtest and final test together, the whole 95% range of the difference is below 0.
    2. Over all maps like our site, the final test alone, the log loss is lower.
    3. Over the Night Shift maps that our site would have shown, the final test alone, the log loss is lower.
    4. The same as 3, for the backtest and the final test together.

Otherwise the formula stays, because it is much simpler. What this can't tell us:

    * The backtest is used twice, to pick the challenger and in rules 1 and 4. The settings of the formula and of the
      challenger were chosen on it too. So only the final test is fair, and passing rule 1 is less proof than "95%" sounds.
    * The final test has 122 Night Shift maps that the site would have shown. That is too few to prove a small difference.
      They were also in the final test of iteration 7, with the real line-ups. The other pro maps in it are new.

Result (30 December 2026): all four are no, so the formula stays on the site.

Output: data/processed/tuning_settings.csv    every group of settings that we tried, with its score on the backtest
        data/processed/tuning_maps.csv        one row per map: which test it is in, who won, and the chance of every model
                                              Notebook iterations/8_tuning_and_combining.ipynb reads both files

Takes about 6 minutes with 4 processors, and 11 with --final. Made with the help of Claude Opus 5.6 (Anthropic, 2026).
"""

from __future__ import annotations

import importlib
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from itertools import product

import numpy as np
import pandas as pd

import evaluation
from build_model import shown_on_site
from models import common, tuning
from models.earlier import EARLIER
from player_ratings import FILE_AGE, PROCESSED

SETTINGS_FILE, MAPS_FILE = PROCESSED / "tuning_settings.csv", PROCESSED / "tuning_maps.csv"
PROCESSES = 4

# What we try, and how many. The first value of every list is the one of iteration 7. That group is always tried, and the
# others are drawn from the whole grid. The slowest models get the fewest tries.
GRIDS = {
    "learned_ratings": ({"stay_close": [100, 30, 300, 1000]}, 4),
    "whole_history": ({"prior_sd": [1000, 600, 1600], "drift": [800, 300, 2000], "mates_sd": [600, 400, 1000]}, 7),
    "random_forest": ({"rows_per_leaf": [25, 10, 50, 100, 200], "share_of_rows": [0.5, 0.25],
                       "columns_per_split": ["sqrt", 0.5, 1.0]}, 12),
    "gradient_boosting": ({"trees": [100, 25, 50, 200], "step": [0.1, 0.03], "depth": [2, 1, 3],
                           "min_leaf": [100, 50, 200]}, 20),
    "support_vector_machine": ({"c": [0.01, 0.003, 0.03, 0.1, 1], "gamma": [0.05, 0.01, 0.2]}, 15),
}
RATINGS = ["formula", "whole_history", "learned_ratings"]
CHALLENGER = "average_ratings"
ABOUT_THE_MAP = ["test", "map_uid", "series_uid", "is_dlns", "shown", "team1_win"]


def settings_to_try(name: str) -> list[dict]:
    grid, tries = GRIDS[name]
    every = [dict(zip(grid, values)) for values in product(*grid.values())]
    drawn = np.random.default_rng(0).permutation(np.arange(1, len(every)))[: tries - 1]
    return [every[0], *(every[i] for i in sorted(drawn))]


def like_our_site(data: pd.DataFrame) -> pd.DataFrame:
    """The maps with a draft where both teams had 3 pro maps or more in the file of the day before.

    The site has the same rule, but it only shows and counts Night Shift. With all pro maps we have twice as many maps to
    choose with. `shown` says which ones the site would really have shown.
    """
    dates = pd.to_datetime(data["datetime_utc"])
    played = {team: np.sort(maps.to_numpy()) for team, maps in
              pd.concat([dates.set_axis(data["team1"]), dates.set_axis(data["team2"])]).groupby(level=0)}
    fewest = [min(np.searchsorted(played[team], date) for team in teams)
              for date, *teams in zip((dates - FILE_AGE).to_numpy(), data["team1"], data["team2"])]
    enough = np.array(fewest) >= tuning.FEWEST_MAPS
    maps = data[enough & data["has_draft"] & (data["datetime_utc"] >= tuning.FIRST_FOLD)]
    shown = shown_on_site(data)
    return maps.assign(shown=maps["map_uid"].isin(shown.index[shown]),
                       test=np.where(maps["datetime_utc"] < evaluation.TEST_START, "backtest", "final"))


def predictions(name: str, settings: dict, test: str) -> pd.Series:
    """The log-odds of one model for all maps of that test."""
    data = evaluation.load_data()
    maps = like_our_site(data)
    model = EARLIER.get(name) or importlib.import_module(f"models.{name}").predict
    return tuning.walk_forward(data, maps[maps["test"] == test], partial(model, file_age=FILE_AGE, **settings))


def run_all(tasks: list[tuple[str, dict, str]]) -> list[pd.Series]:
    with ProcessPoolExecutor(PROCESSES) as pool:
        return list(pool.map(predictions, *zip(*tasks)))


def try_settings(maps: pd.DataFrame, final: bool) -> dict[str, pd.DataFrame]:
    """Per model a table of log-odds: a row per map and a column per group of settings.

    In the final test only the settings of iteration 7 and the ones that were best on the backtest get a chance.
    """
    tasks = [(name, settings, "backtest") for name in GRIDS for settings in settings_to_try(name)]
    results = run_all(tasks)
    tried = {name: pd.DataFrame({json.dumps(settings): result for (model, settings, _), result in zip(tasks, results)
                                 if model == name}) for name in GRIDS}
    if final:
        won = maps[maps["test"] == "backtest"].set_index("map_uid")["team1_win"]
        again = []
        for name, table in tried.items():
            best = tuning.log_loss(table.loc[won.index].to_numpy(), won.to_numpy()).mean(axis=0).argmin()
            again += [(name, json.loads(settings), "final") for settings in {table.columns[0], table.columns[best]}]
        for name in GRIDS:
            new = {json.dumps(settings): result for (model, settings, _), result in zip(again, run_all(again)) if model == name}
            tried[name] = pd.concat([tried[name], pd.DataFrame(new)])
    return {name: table.loc[maps["map_uid"]] for name, table in tried.items()}


def earlier_models(maps: pd.DataFrame) -> pd.DataFrame:
    """The log-odds of the models from before iteration 7: a row per map and a column per model."""
    tests = maps["test"].unique()
    results = run_all([(name, {}, test) for name in EARLIER for test in tests])
    parts = [results[i:i + len(tests)] for i in range(0, len(results), len(tests))]
    return pd.DataFrame({name: pd.concat(part) for name, part in zip(EARLIER, parts)}).loc[maps["map_uid"]]


def combine(maps: pd.DataFrame, tried: dict[str, pd.DataFrame]) -> pd.DataFrame:
    """The log-odds of every model, every tuned model and every combination, for the backtest months and the final test."""
    won, folds = maps["team1_win"].to_numpy(), tuning.folds(maps)
    scored = [*evaluation.BACKTEST_MONTHS, evaluation.TEST_START[:7]]
    models = pd.DataFrame({"formula": common.load_features(FILE_AGE)["formula"].loc[maps["map_uid"]]})
    for name, table in tried.items():
        models[name] = table.iloc[:, 0]
    tuned = pd.DataFrame({name: tuning.choose(table, won, folds, scored) for name, table in tried.items()}, index=models.index)
    tuned.insert(0, "formula", models["formula"])

    result = models.join(tuned.drop(columns="formula").add_suffix("_tuned"))
    for group, names in (("ratings", RATINGS), ("all", list(models))):
        result[f"average_{group}"] = models[names].mean(axis=1)
        result[f"average_{group}_tuned"] = tuned[names].mean(axis=1)
        result[f"stacked_{group}"] = tuning.stack(models[names], won, folds, scored)
    return result[np.isin(folds, scored)]


def verdict(table: pd.DataFrame) -> None:
    """Print the four rules at the top of this file."""
    final, shown = table["test"] == "final", table["shown"]
    differences = [evaluation.compare(maps.assign(p=maps[CHALLENGER]), maps.assign(p=maps["formula"]))
                   for maps in (table, table[final], table[final & shown], table[shown])]
    rules = [differences[0]["high"] < 0, *(d["difference"] < 0 for d in differences[1:])]
    print(f"\n{CHALLENGER} against the formula")
    for number, (passed, d) in enumerate(zip(rules, differences), start=1):
        print(f"rule {number}: {d['difference']:+.4f} (95%: {d['low']:+.4f} to {d['high']:+.4f}) {'yes' if passed else 'no'}")
    print("On the site:", CHALLENGER if all(rules) else "the formula")


def main() -> None:
    final = "--final" in sys.argv
    maps = like_our_site(evaluation.load_data())
    maps = maps if final else maps[maps["test"] == "backtest"]
    tried = try_settings(maps, final)
    chances = tuning.to_chance(combine(maps, tried).join(earlier_models(maps)))
    table = maps[ABOUT_THE_MAP].merge(chances.round(6), left_on="map_uid", right_index=True, validate="one_to_one")
    table.to_csv(MAPS_FILE, index=False)

    backtest = (maps["test"] == "backtest").to_numpy() & (maps["datetime_utc"] >= evaluation.BACKTEST_MONTHS[0]).to_numpy()
    won = maps["team1_win"].to_numpy()[backtest]
    pd.DataFrame([{"model": name, "settings": settings, "log_loss": tuning.log_loss(column.to_numpy()[backtest], won).mean()}
                  for name, columns in tried.items() for settings, column in columns.items()]
                 ).round(5).to_csv(SETTINGS_FILE, index=False)

    for test, rows in table.groupby("test"):
        for group, some in {"Night Shift, shown on our site": rows[rows["shown"]], "all maps like our site": rows}.items():
            print(f"\n{test}, {group}: {len(some)} maps, compared with the formula")
            for name in chances:
                evaluation.report(name, some.assign(p=some[name]), some.assign(p=some["formula"]))
    if final:
        verdict(table)


if __name__ == "__main__":
    main()
