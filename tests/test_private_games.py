"""Can the private games of iteration 3 look into the future? They could in our first version."""

import pandas as pd

import private_games


def test_a_scrim_counts_from_the_moment_that_the_players_are_pros(tmp_path, monkeypatch):
    """On the day of a scrim nobody knows who becomes a pro later. Using it right away would be looking into the future.

    Game 2 is the pro map itself. The API lists it as a private game too, but it may not count twice.
    """
    scrim = pd.DataFrame({"match_id": 1, "start_time": "2026-01-01 20:00:00", "duration_s": 1800, "account_id": range(12),
                          "team": ["Team0"] * 6 + ["Team1"] * 6, "won": [1] * 6 + [0] * 6})
    first_pro_map = pd.Timestamp("2026-01-10 20:00", tz="UTC")
    pros = pd.DataFrame({"match_id": 2, "account_id": range(11), "start_time": int(first_pro_map.timestamp())})
    (tmp_path / "scrims").mkdir()
    pd.concat([scrim, scrim.assign(match_id=2)]).to_csv(tmp_path / "scrims" / "2026-01.csv", index=False)
    pros.to_csv(tmp_path / "map_players.csv", index=False)
    pros.to_csv(tmp_path / "match_players.csv", index=False)
    monkeypatch.setattr(private_games, "GAMES_DIR", tmp_path / "scrims")
    monkeypatch.setattr(private_games, "PRO_PLAYERS_FILE", tmp_path / "map_players.csv")
    monkeypatch.setattr(private_games, "API_DIR", tmp_path)

    games = private_games.load_private_games()
    assert games["map_uid"].tolist() == [1] and games["end"].tolist() == [first_pro_map]
