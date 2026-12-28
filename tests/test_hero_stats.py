"""Is a hero worth the points we say, and only from days before the map?"""

import pandas as pd
import pytest

from hero_stats import draft_points, hero_points

DAY = pd.Timestamp("2026-01-10")


def hero_days(day, wins, games=100_000):
    """One day on which hero 1 won `wins` of its games, and hero 2 the other ones."""
    return [{"day": day, "hero_id": 1, "wins": wins, "matches": games},
            {"day": day, "hero_id": 2, "wins": games - wins, "matches": games}]


def test_one_percent_above_average_is_worth_2_and_a_half_points():
    points = hero_points(pd.DataFrame(hero_days(DAY, wins=51_000)))
    tomorrow = DAY + pd.Timedelta(days=1)
    assert points.loc[tomorrow, 1] == pytest.approx(2.5, abs=0.02)
    assert points.loc[tomorrow, 2] == pytest.approx(-2.5, abs=0.02)


def test_games_of_the_day_itself_do_not_count():
    points = hero_points(pd.DataFrame(hero_days(DAY, wins=60_000)))
    assert points.loc[DAY, 1] == 0
    assert points.loc[DAY + pd.Timedelta(days=1), 1] > 0


def test_two_weeks_are_14_days_also_when_there_were_no_games_in_between():
    points = hero_points(pd.DataFrame(hero_days(DAY, wins=60_000) + hero_days(DAY + pd.Timedelta(days=20), wins=50_000)))
    assert points.loc[DAY + pd.Timedelta(days=14), 1] > 0
    assert points.loc[DAY + pd.Timedelta(days=15), 1] == 0
    assert points.loc[DAY + pd.Timedelta(days=21), 1] == 0


def test_a_hero_with_few_games_stays_close_to_average():
    points = hero_points(pd.DataFrame(hero_days(DAY, wins=2, games=2)))
    assert points.loc[DAY + pd.Timedelta(days=1), 1] < 2.5


def test_an_open_slot_counts_as_zero():
    points = pd.DataFrame({1: [10.0], 2: [-4.0]}, index=[DAY])
    assert draft_points(points, DAY, []) == 0
    assert draft_points(points, DAY, [1]) == 10
    assert draft_points(points, DAY, [1, 2]) == 6
