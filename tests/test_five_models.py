"""The rules for every model of iteration 7: treat both teams the same, and never use something from the future."""

import importlib

import numpy as np
import pandas as pd
import pytest

import evaluation
import player_ratings
from models import common

MODELS = ["random_forest", "gradient_boosting", "support_vector_machine", "whole_history", "learned_ratings"]
MONTH = "2026-05"
DAY = "2026-05-16"


def load(name: str):
    if name == "learned_ratings":
        pytest.importorskip("jax", reason="run with: uv run --group experiments pytest")
    return importlib.import_module(f"models.{name}")


def forget_everything(module) -> None:
    """Empty every cache, so that a model reads the files again."""
    for thing in [*vars(common).values(), *vars(module).values()]:
        if hasattr(thing, "cache_clear"):
            thing.cache_clear()


def train_and_test() -> tuple[pd.DataFrame, pd.DataFrame]:
    data = evaluation.load_data()
    test = data[data["datetime_utc"].str.startswith(MONTH) & data["has_draft"]]
    return data[data["datetime_utc"] < MONTH], test.drop(columns="team1_win")


def test_a_map_from_the_other_side_is_the_same_map():
    x = common.load_features()
    pd.testing.assert_frame_equal(common.swap(common.swap(x)), x)
    twice, won = common.both_ways(x, evaluation.load_data()["team1_win"])
    assert len(twice) == len(won) == 2 * len(x)
    assert won.mean() == 0.5


def test_the_player_table_has_the_same_strength_as_our_final_model():
    players = common.player_table(player_ratings.load_pro_maps())
    strengths = pd.read_csv(player_ratings.PROCESSED / "strengths.csv", index_col="map_uid").loc[players.index]
    for side in (1, 2):
        best_three = players[[f"t{side}_player{place}" for place in (1, 2, 3)]].mean(axis=1)
        assert best_three.to_numpy() == pytest.approx(strengths[f"strength{side}"].to_numpy(), abs=0.051)


@pytest.mark.parametrize("name", MODELS)
def test_deleting_the_future_changes_no_earlier_prediction(name, tmp_path, monkeypatch):
    """Throw away everything after a day from every input file. Predictions from before that day must stay the same."""
    model = load(name)
    forget_everything(model)
    train, test = train_and_test()
    with_future = pd.Series(model.predict(train, test), index=test["map_uid"])
    assert with_future.between(0.001, 0.999).all()

    maps = player_ratings.load_pro_maps()
    earlier = set(maps.loc[maps["start"] < pd.Timestamp(DAY, tz="UTC"), "map_uid"])
    for file in ("model_dataset.csv", "map_players.csv", "strengths.csv"):
        table = pd.read_csv(player_ratings.PROCESSED / file)
        table[table["map_uid"].isin(earlier)].to_csv(tmp_path / file, index=False)
    matches = pd.read_csv(player_ratings.API_DIR / "match_players.csv")
    matches[matches["start_time"] < pd.Timestamp(DAY).timestamp()].to_csv(tmp_path / "match_players.csv", index=False)
    monkeypatch.setattr(evaluation, "DATASET", tmp_path / "model_dataset.csv")
    monkeypatch.setattr(player_ratings, "PROCESSED", tmp_path)
    monkeypatch.setattr(player_ratings, "API_DIR", tmp_path)
    monkeypatch.setattr(common, "PROCESSED", tmp_path)

    forget_everything(model)
    train, test = train_and_test()
    without_future = pd.Series(model.predict(train, test), index=test["map_uid"])
    forget_everything(model)

    assert 20 < len(without_future) < len(with_future)
    np.testing.assert_allclose(without_future, with_future.loc[without_future.index], atol=1e-4)
