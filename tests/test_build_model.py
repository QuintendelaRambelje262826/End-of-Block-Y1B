"""Does build_model.py count the Night Shift maps of every team correctly? The site shows those numbers."""

import pandas as pd

from build_model import shown_on_site, team_table
from player_ratings import PlayerRatings


def series(date, maps, team1="Red", team2="Blue", is_dlns=True):
    """The rows of one series in the dataset, only with the columns that we need here."""
    name = f"{date} {team1}-{team2}"
    return [{"map_uid": f"{name} {i}", "series_uid": name, "datetime_utc": f"{date}T{10 + i}:00", "team1": team1, "team2": team2,
             "is_dlns": is_dlns} for i in range(maps)]


def test_the_site_shows_a_chance_after_three_maps_of_both_teams():
    data = pd.DataFrame(series("2026-01-01", 2) + series("2026-01-08", 3) + series("2026-01-15", 1)
                        + series("2026-01-15", 1, team2="Green"))
    shown = shown_on_site(data)
    # On 8 January they only have the two maps of 1 January. The first two maps of the evening don't help the third one
    assert not shown["2026-01-08 Red-Blue 0"] and not shown["2026-01-08 Red-Blue 2"]
    assert shown["2026-01-15 Red-Blue 0"]
    assert not shown["2026-01-15 Red-Green 0"]  # Red has enough maps, Green has none


def test_an_older_file_knows_fewer_maps():
    data = pd.DataFrame(series("2026-01-01", 3) + series("2026-01-08", 1))
    assert shown_on_site(data)["2026-01-08 Red-Blue 0"]
    assert not shown_on_site(data, file_age=pd.Timedelta(days=10))["2026-01-08 Red-Blue 0"]


def test_maps_of_other_events_do_not_count():
    """The site says how many Night Shift maps a team has, so only those can be the reason to show a chance."""
    shown = shown_on_site(pd.DataFrame(series("2026-01-01", 9, is_dlns=False) + series("2026-01-08", 1)))
    assert list(shown.index) == ["2026-01-08 Red-Blue 0"] and not shown.any()


def test_a_meeting_is_a_series_and_not_a_map():
    """Two series between Red and Blue, one of three maps and one of two maps, are 5 maps but only 2 meetings."""
    data = pd.DataFrame(series("2026-01-01", 3) + series("2026-01-08", 2) + series("2026-01-09", 1, is_dlns=False))
    maps = pd.DataFrame({"start": [], "end": []}, dtype="datetime64[ns, UTC]")  # no maps to learn from
    red = team_table(data, maps, PlayerRatings())["red"]
    assert (red["maps"], red["meetings"]) == (5, {"blue": 2})
