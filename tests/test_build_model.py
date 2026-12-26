"""Does build_model.py count the Night Shift maps of every team correctly? The site shows those numbers."""

import pandas as pd

from build_model import shown_on_site, team_table
from player_ratings import PlayerRatings


def series(tournament, maps, team1="Red", team2="Blue", is_dlns=True):
    """The rows of one series in the dataset, only with the columns that we need here."""
    name = f"{tournament} {team1}-{team2}"
    return [{"map_uid": f"{name} {i}", "series_uid": name, "tournament": tournament, "team1": team1, "team2": team2,
             "is_dlns": is_dlns} for i in range(maps)]


def test_a_team_needs_three_maps_of_earlier_night_shifts():
    """The site only shows a chance when both teams have played enough.

    The events are in the order of time and not of the alphabet: that would put NS 10 before NS 9.
    """
    data = pd.DataFrame(series("NS 9", 2) + series("NS 10", 3) + series("NS 11", 1) + series("NS 11", 1, team2="Green"))
    shown = shown_on_site(data)
    assert not shown["NS 9 Red-Blue 0"]
    # after two maps in NS 9 they still have too few. The first two maps of NS 10 don't help the third one
    assert not shown["NS 10 Red-Blue 0"] and not shown["NS 10 Red-Blue 2"]
    assert shown["NS 11 Red-Blue 0"]
    assert not shown["NS 11 Red-Green 0"]  # Red has enough maps, Green has none


def test_maps_of_other_events_do_not_count():
    """The site says how many Night Shift maps a team has, so only those can be the reason to show a chance."""
    shown = shown_on_site(pd.DataFrame(series("Other cup", 9, is_dlns=False) + series("NS 1", 1)))
    assert list(shown.index) == ["NS 1 Red-Blue 0"] and not shown.any()


def test_a_meeting_is_a_series_and_not_a_map():
    """Two series between Red and Blue, one of three maps and one of two maps, are 5 maps but only 2 meetings."""
    data = pd.DataFrame(series("NS 1", 3) + series("NS 2", 2) + series("Other cup", 1, is_dlns=False))
    maps = pd.DataFrame({"start": [], "end": []}, dtype="datetime64[ns, UTC]")  # no maps to learn from
    red = team_table(data, maps, PlayerRatings())["red"]
    assert (red["maps"], red["meetings"]) == (5, {"blue": 2})
