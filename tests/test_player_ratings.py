"""Do the ratings do what we say, and can they never look into the future?"""

import pandas as pd
import pytest

import player_ratings
from player_ratings import PlayerRatings, chance, load_private_games, load_pro_maps, replay

# two made-up teams
RED, BLUE = ["r1", "r2", "r3", "r4", "r5", "r6"], ["b1", "b2", "b3", "b4", "b5", "b6"]


def game(name, start, winner, loser, winners, losers, minutes=30):
    """One made-up game, in the shape that `replay` needs. Team 1 is always the winner."""
    start = pd.Timestamp(start, tz="UTC")
    return {"map_uid": name, "start": start, "end": start + pd.Timedelta(minutes=minutes), "team1": winner, "team2": loser,
            "players1": winners, "players2": losers, "team1_win": 1}


def test_chance_follows_the_elo_formula():
    assert chance(1500, 1500) == 0.5
    assert chance(1600, 1500) == pytest.approx(0.640, abs=0.001)
    assert chance(1600, 1500) + chance(1500, 1600) == pytest.approx(1)


def test_a_win_between_equal_teams_is_worth_24_points():
    ratings = PlayerRatings()
    ratings.learn(RED, BLUE)
    assert ratings.strength(RED) == 1524  # K = 48, and the winners had a chance of 50%: 48 * (1 - 0.5)
    assert ratings.strength(BLUE) == 1476


def test_a_rating_follows_the_player_to_a_new_team():
    """The whole idea of iteration 2: the same people under a new name keep their points."""
    strengths, _ = replay(pd.DataFrame([
        game("map 1", "2026-01-01 20:00", "Old name", "Blue", RED, BLUE),
        game("map 2", "2026-01-02 20:00", "New name", "Blue", RED, BLUE),
    ]))
    assert strengths.loc["map 2", "strength1"] == 1524


def test_the_site_version_uses_the_last_known_players():
    """Red plays its second map with a stand-in. The site can't know that before the map, so it uses the old line-up."""
    stand_in = ["new player"] + RED[1:]
    strengths, _ = replay(pd.DataFrame([
        game("map 1", "2026-01-01 20:00", "Red", "Blue", RED, BLUE),
        game("map 2", "2026-01-02 20:00", "Red", "Blue", stand_in, BLUE),
    ]))
    assert strengths.loc["map 2", "site1"] == 1524
    assert strengths.loc["map 2", "strength1"] == (1500 + 5 * 1524) / 6


def test_a_result_counts_after_the_game_and_not_during_it():
    first = game("long game", "2026-01-01 20:00", "Red", "Blue", RED, BLUE, minutes=60)
    during = game("during", "2026-01-01 20:30", "Red", "Green", RED, ["g"] * 6)
    after = game("after", "2026-01-01 21:30", "Red", "Green", RED, ["g"] * 6)
    strengths, _ = replay(pd.DataFrame([first, during, after]))
    assert strengths.loc["during", "strength1"] == 1500
    assert strengths.loc["after", "strength1"] > 1500


def test_a_scrim_counts_from_the_moment_that_the_players_are_pros(tmp_path, monkeypatch):
    """On the day of a scrim nobody knows who becomes a pro later. Using it right away would be looking into the future."""
    scrim = pd.DataFrame({"match_id": 1, "start_time": "2026-01-01 20:00:00", "duration_s": 1800, "account_id": range(12),
                          "team": ["Team0"] * 6 + ["Team1"] * 6, "hero_id": range(12), "won": [1] * 6 + [0] * 6})
    first_pro_map = pd.Timestamp("2026-01-10 20:00", tz="UTC")
    pros = pd.DataFrame({"match_id": 2, "account_id": range(11), "start_time": int(first_pro_map.timestamp())})
    (tmp_path / "scrims").mkdir()
    scrim.to_csv(tmp_path / "scrims" / "2026-01.csv", index=False)
    pros.to_csv(tmp_path / "map_players.csv", index=False)
    pros.to_csv(tmp_path / "match_players.csv", index=False)
    monkeypatch.setattr(player_ratings, "GAMES_DIR", tmp_path / "scrims")
    monkeypatch.setattr(player_ratings, "PROCESSED", tmp_path)
    monkeypatch.setattr(player_ratings, "API_DIR", tmp_path)

    assert load_private_games()["end"].tolist() == [first_pro_map]


def test_later_results_never_change_an_earlier_prediction():
    """The most important test of the project: turn around every result after a day in our real data."""
    maps, day = load_pro_maps(), pd.Timestamp("2026-06-01", tz="UTC")
    turned = maps.assign(team1_win=maps["team1_win"].where(maps["end"] < day, 1 - maps["team1_win"]))
    before, after = maps.loc[maps["start"] < day, "map_uid"], maps.loc[maps["start"] > day, "map_uid"]
    real, changed = replay(maps)[0], replay(turned)[0]
    assert real.loc[before].equals(changed.loc[before])
    assert not real.loc[after].equals(changed.loc[after])  # the test itself works: later predictions do change
