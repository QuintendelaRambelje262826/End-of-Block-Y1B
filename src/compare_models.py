"""Score the five models of iteration 7 in one go, next to our final model and the team Elo.

    uv run --group experiments python src/compare_models.py            the backtest, to choose with
    uv run --group experiments python src/compare_models.py --final    also the final test. Only when all choices are made

Output: data/processed/five_models.csv    one row per map: which test it is in, who won, and the chance of every model.
                                          Notebook iterations/7_five_models.ipynb reads this file

Takes about a minute and a half. Made with the help of Claude Opus 5.6 (Anthropic, 2026).
"""

from __future__ import annotations

import importlib
import sys
from concurrent.futures import ProcessPoolExecutor
from functools import partial

import pandas as pd

import evaluation
from models.common import formula
from player_ratings import PROCESSED

FIVE = ["random_forest", "gradient_boosting", "support_vector_machine", "whole_history", "learned_ratings"]
OUTPUT = PROCESSED / "five_models.csv"
ABOUT_THE_MAP = ["test", "map_uid", "series_uid", "is_dlns", "team1_win"]


def team_elo(train: pd.DataFrame, test: pd.DataFrame) -> pd.Series:
    return test["elo_win_prob"]


def get_model(name: str) -> evaluation.Model:
    if name in FIVE:
        return importlib.import_module(f"models.{name}").predict
    return {"team_elo": team_elo, "formula": formula}[name]


def predictions(name: str, final: bool) -> pd.DataFrame:
    """The chances of one model: all pro maps of the backtest, and the Night Shift maps of the final test if `final`."""
    data, model = evaluation.load_data(), get_model(name)
    tests = [evaluation.backtest(data, model, all_pro_maps=True).assign(test="backtest")]
    if final:
        tests.append(evaluation.final_test(data, model).assign(test="final"))
    return pd.concat(tests, ignore_index=True)[[*ABOUT_THE_MAP, "p"]].rename(columns={"p": name})


def main() -> None:
    final = "--final" in sys.argv
    with ProcessPoolExecutor(max_workers=4) as pool:
        tables = list(pool.map(partial(predictions, final=final), ["team_elo", "formula", *FIVE]))
    table = tables[0]
    for other in tables[1:]:
        table = table.merge(other, on=ABOUT_THE_MAP, validate="one_to_one")
    table.round(6).to_csv(OUTPUT, index=False)

    for test, maps in table.groupby("test"):
        groups = {"Night Shift": maps[maps["is_dlns"]], "all pro maps": maps} if test == "backtest" else {"Night Shift": maps}
        for group, rows in groups.items():
            print(f"\n{test}, {group}: {len(rows)} maps, compared with the formula")
            for name in ["team_elo", "formula", *FIVE]:
                evaluation.report(name, rows.assign(p=rows[name]), rows.assign(p=rows["formula"]))


if __name__ == "__main__":
    main()
