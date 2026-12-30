"""The rules for every model of iterations 7 and 8: treat both teams the same, and never use something from the future."""

import importlib
import sys

import numpy as np
import pandas as pd
import pytest

import evaluation
import player_ratings
from models import common, earlier

MODELS = ["random_forest", "gradient_boosting", "support_vector_machine", "whole_history", "learned_ratings"]
SITUATIONS = {"with the real line-ups": None, "like our site": player_ratings.FILE_AGE}
MONTH = "2026-05"
DAY = "2026-05-16"
BUSY_MOMENT = pd.Timestamp("2025-10-11 18:32:03", tz="UTC")  # 11 maps were being played


def load(name: str) -> evaluation.Model:
    if name in earlier.EARLIER:
        return earlier.EARLIER[name]
    if name == "learned_ratings":
        pytest.importorskip("jax", reason="run with: uv run --group experiments pytest")
    return importlib.import_module(f"models.{name}").predict


def forget_everything(model: evaluation.Model) -> None:
    """Empty every cache, so that a model reads the files again."""
    for thing in [*vars(common).values(), *vars(sys.modules[model.__module__]).values()]:
        if hasattr(thing, "cache_clear"):
            thing.cache_clear()


def predictions(model: evaluation.Model, month: str, file_age: pd.Timedelta | None = None) -> pd.Series:
    """The chance for every map of a month, worked out from the files as they are now."""
    forget_everything(model)
    data = evaluation.load_data()
    test = data[data["datetime_utc"].str.startswith(month) & data["has_draft"]]
    chances = model(data[data["datetime_utc"] < month], test.drop(columns="team1_win"), file_age=file_age)
    forget_everything(model)
    return pd.Series(chances, index=test["map_uid"])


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


def test_our_site_only_learns_from_maps_of_the_day_before():
    """At the end of July 2026 there were maps that a model may learn from at the start of the next map, but not a day earlier."""
    data, maps = evaluation.load_data(), player_ratings.load_pro_maps().set_index("map_uid")
    train, test = data[data["datetime_utc"] < "2026-08"], data[data["datetime_utc"].str.startswith("2026-08")]
    first_start = maps.loc[test["map_uid"], "start"].min()
    for file_age in (pd.Timedelta(0), player_ratings.FILE_AGE):
        known = common.finished(train, test, file_age)
        assert maps.loc[known["map_uid"], "end"].max() < first_start - file_age
    assert len(known) < len(common.finished(train, test))


def read_files_from(folder, monkeypatch) -> None:
    monkeypatch.setattr(evaluation, "DATASET", folder / "model_dataset.csv")
    monkeypatch.setattr(player_ratings, "PROCESSED", folder)
    monkeypatch.setattr(player_ratings, "API_DIR", folder)
    monkeypatch.setattr(common, "PROCESSED", folder)


@pytest.mark.parametrize("name", MODELS)
def test_deleting_the_future_changes_no_earlier_prediction(name, tmp_path, monkeypatch):
    """Throw away everything after a day from every input file. Predictions from before that day must stay the same."""
    model = load(name)
    with_future = predictions(model, MONTH)
    assert with_future.between(0.001, 0.999).all()

    maps = player_ratings.load_pro_maps()
    earlier = set(maps.loc[maps["start"] < pd.Timestamp(DAY, tz="UTC"), "map_uid"])
    for file in ("model_dataset.csv", "map_players.csv", "strengths.csv"):
        table = pd.read_csv(player_ratings.PROCESSED / file)
        table[table["map_uid"].isin(earlier)].to_csv(tmp_path / file, index=False)
    matches = pd.read_csv(player_ratings.API_DIR / "match_players.csv")
    matches[matches["start_time"] < pd.Timestamp(DAY).timestamp()].to_csv(tmp_path / "match_players.csv", index=False)
    read_files_from(tmp_path, monkeypatch)
    without_future = predictions(model, MONTH)

    assert 20 < len(without_future) < len(with_future)
    np.testing.assert_allclose(without_future, with_future.loc[without_future.index], atol=1e-4)


@pytest.mark.parametrize("situation", SITUATIONS)
@pytest.mark.parametrize("name", [*MODELS, *earlier.EARLIER])
def test_a_result_that_is_not_known_yet_changes_nothing(name, situation, tmp_path, monkeypatch):
    """Stand still on an evening when several maps are being played, and give all maps that have not ended another winner.

    The predictions for every map that had started by then must stay the same. This is stricter than the test per day:
    the columns in model_dataset.csv fail it, because they follow the times on Liquipedia.

    Like our site, a prediction is made one day before the start and without the players. So then the maps that have not
    ended also get other players, and the predictions for the maps of the next 24 hours must stay the same.
    """
    model, file_age = load(name), SITUATIONS[situation]
    maps = player_ratings.load_pro_maps().set_index("map_uid")
    assert ((maps["start"] < BUSY_MOMENT) & (maps["end"] > BUSY_MOMENT) & maps["players1"].notna()).sum() == 11
    unknown = set(maps.index[maps["end"] > BUSY_MOMENT])
    month = f"{BUSY_MOMENT:%Y-%m}"
    before, columns = predictions(model, month, file_age), common.load_features(file_age)

    dataset = pd.read_csv(evaluation.DATASET)
    dataset["team1_win"] = dataset["team1_win"].where(~dataset["map_uid"].isin(unknown), 1 - dataset["team1_win"])
    dataset.to_csv(tmp_path / "model_dataset.csv", index=False)
    players = pd.read_csv(player_ratings.PROCESSED / "map_players.csv")
    players.loc[players["map_uid"].isin(unknown), ["won", "kills", "net_worth", "player_damage"]] = 0
    if file_age is not None:
        players.loc[players["map_uid"].isin(unknown), "account_id"] += 10**10
    players.to_csv(tmp_path / "map_players.csv", index=False)
    for folder, file in ((player_ratings.PROCESSED, "strengths.csv"), (player_ratings.API_DIR, "match_players.csv")):
        (tmp_path / file).write_bytes((folder / file).read_bytes())
    read_files_from(tmp_path, monkeypatch)
    after = predictions(model, month, file_age)

    predicted_at = maps["start"] - (file_age or pd.Timedelta(0))
    already = [map_uid for map_uid in before.index if predicted_at[map_uid] <= BUSY_MOMENT]
    assert len(already) > 20
    np.testing.assert_allclose(after[already], before[already], atol=1e-4)
    assert not np.allclose(common.load_features(file_age), columns)  # later maps do change: the other winners were really read
