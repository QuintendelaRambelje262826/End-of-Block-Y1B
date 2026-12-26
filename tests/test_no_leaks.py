"""The most important test of the project: no prediction may use something from the future."""

import pandas as pd

import hero_stats
import player_ratings
from build_model import map_strengths


def test_deleting_the_future_changes_no_earlier_prediction(tmp_path, monkeypatch):
    """Throw away everything after a day, from every input file, and calculate all strengths again.

    If a prediction from before that day is different now, it used something that nobody could know at that moment.
    This is how we found the mistake in our first version of iteration 3.
    """
    day = pd.Timestamp("2026-06-01", tz="UTC")
    maps = player_ratings.load_pro_maps()
    with_future, _ = map_strengths(maps, hero_stats.load_hero_points())

    # copy every input file, without the rows from after the day
    earlier = set(maps.loc[maps["start"] < day, "map_uid"])
    for name in ("model_dataset.csv", "map_players.csv"):
        table = pd.read_csv(player_ratings.PROCESSED / name)
        table[table["map_uid"].isin(earlier)].to_csv(tmp_path / name, index=False)
    matches = pd.read_csv(player_ratings.API_DIR / "match_players.csv")
    matches[matches["start_time"] < day.timestamp()].to_csv(tmp_path / "match_players.csv", index=False)
    hero_days = pd.read_csv(hero_stats.HERO_DAYS_FILE)
    hero_days[hero_days["day"] < f"{day:%Y-%m-%d}"].to_csv(tmp_path / "hero_days.csv", index=False)

    # let our code read the copies
    monkeypatch.setattr(player_ratings, "PROCESSED", tmp_path)
    monkeypatch.setattr(player_ratings, "API_DIR", tmp_path)
    monkeypatch.setattr(hero_stats, "HERO_DAYS_FILE", tmp_path / "hero_days.csv")
    without_future, _ = map_strengths(player_ratings.load_pro_maps(), hero_stats.load_hero_points())

    assert len(without_future) == len(earlier) > 3000
    assert without_future.equals(with_future.loc[without_future.index])
