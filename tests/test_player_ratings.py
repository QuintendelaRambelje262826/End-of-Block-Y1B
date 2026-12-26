"""Do the ratings do what we say?"""

import pandas as pd
import pytest

from evaluation import load_data
from player_ratings import PLAIN_ELO, PlayerRatings, chance, load_pro_maps, replay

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


def test_a_win_counts_for_more_when_the_players_are_new():
    """Between equal teams the winners get K * (1 - 0.5) points: K = 128 for new players, 32 after 20 maps."""
    ratings = PlayerRatings()
    ratings.learn(RED, BLUE)
    assert (ratings.strength(RED), ratings.strength(BLUE)) == (1564, 1436)

    experienced = PlayerRatings()
    experienced.maps.update({player: 20 for player in RED + BLUE})
    experienced.learn(RED, BLUE)
    assert (experienced.strength(RED), experienced.strength(BLUE)) == (1516, 1484)


def test_the_strength_is_the_average_of_the_best_three():
    ratings = PlayerRatings()
    ratings.rating.update({"r1": 1800, "r2": 1000, "r3": 1700, "r4": 1000, "r5": 1600, "r6": 1000})
    assert ratings.strength(RED) == 1700


def test_everyone_moves_5_percent_towards_their_own_team():
    ratings = PlayerRatings(k=0, k_new=0)  # no points for the result, so only the move towards the team is left
    ratings.rating.update({"r1": 1800, "r2": 1000, "r3": 1700, "r4": 1000, "r5": 1600, "r6": 1000})
    ratings.learn(RED, BLUE)  # the strength of red is 1700
    assert ratings.rating["r1"] == pytest.approx(1800 - 0.05 * 100)
    assert ratings.rating["r2"] == pytest.approx(1000 + 0.05 * 700)


def test_plain_elo_is_the_rule_of_iteration_2():
    """The same K for everyone and all six players count, so a win between equal teams is worth 48 * 0.5 points."""
    ratings = PlayerRatings(**PLAIN_ELO)
    ratings.rating["r1"] = 1560
    assert ratings.strength(RED) == 1510
    ratings = PlayerRatings(**PLAIN_ELO)
    ratings.learn(RED, BLUE)
    assert (ratings.strength(RED), ratings.strength(BLUE)) == (1524, 1476)


def test_a_rating_follows_the_player_to_a_new_team():
    """The whole idea of iteration 2: the same people under a new name keep their points."""
    strengths, _ = replay(pd.DataFrame([
        game("map 1", "2026-01-01 20:00", "Old name", "Blue", RED, BLUE),
        game("map 2", "2026-01-02 20:00", "New name", "Blue", RED, BLUE),
    ]))
    assert strengths.loc["map 2", "strength1"] == 1564


def test_the_site_knows_the_last_players_and_not_the_real_ones():
    """Two days later Red plays with four stand-ins. The site can't know that, so it still uses the old line-up."""
    stand_ins = ["new 1", "new 2", "new 3", "new 4"] + RED[4:]
    strengths, _ = replay(pd.DataFrame([
        game("map 1", "2026-01-01 20:00", "Red", "Blue", RED, BLUE),
        game("map 2", "2026-01-03 20:00", "Red", "Blue", stand_ins, BLUE),
    ]))
    assert strengths.loc["map 2", "strength1"] == (1564 + 1564 + 1500) / 3
    assert strengths.loc["map 2", "site1"] == 1564


def test_the_site_does_not_know_the_results_of_the_same_evening():
    """The site works with a file from before the evening, so map 1 doesn't help it to predict map 2."""
    strengths, _ = replay(pd.DataFrame([
        game("map 1", "2026-01-01 20:00", "Red", "Blue", RED, BLUE),
        game("map 2", "2026-01-01 21:00", "Red", "Blue", RED, BLUE),
    ]))
    assert strengths.loc["map 2", "strength1"] == 1564
    assert strengths.loc["map 2", "site1"] == 1500


def test_a_result_counts_after_the_game_and_not_during_it():
    first = game("long game", "2026-01-01 20:00", "Red", "Blue", RED, BLUE, minutes=60)
    during = game("during", "2026-01-01 20:30", "Red", "Green", RED, ["g"] * 6)
    after = game("after", "2026-01-01 21:30", "Red", "Green", RED, ["g"] * 6)
    strengths, _ = replay(pd.DataFrame([first, during, after]))
    assert strengths.loc["during", "strength1"] == 1500
    assert strengths.loc["after", "strength1"] > 1500


def test_a_game_can_count_twice_or_not_at_all():
    """The reruns for the likely range use this: some days count more than once, other days don't count."""
    maps = pd.DataFrame([game("map 1", "2026-01-01 20:00", "Red", "Blue", RED, BLUE)])
    never, once, twice = [replay(maps.assign(times=times))[1].strength(RED) for times in (0, 1, 2)]
    assert never == 1500 and once == 1564
    assert twice > once


def test_a_game_without_a_length_is_refused():
    """With the same start and end a game would be learned before it is predicted, so it would know its own result."""
    with pytest.raises(AssertionError):
        replay(pd.DataFrame([game("map 1", "2026-01-01 20:00", "Red", "Blue", RED, BLUE, minutes=0)]))


def test_we_stay_two_days_away_from_a_time_that_can_be_wrong():
    """Maps that are not in the API only have the time on Liquipedia. We predict two days earlier and learn two days later."""
    maps = load_pro_maps().set_index("map_uid")
    maps["listed"] = pd.to_datetime(load_data().set_index("map_uid")["datetime_utc"], utc=True)
    unsure = maps[maps["players1"].isna()]
    assert (unsure["start"] == unsure["listed"] - pd.Timedelta(days=2)).all()
    assert (unsure["end"] == unsure["listed"] + pd.Timedelta(days=2)).all()
