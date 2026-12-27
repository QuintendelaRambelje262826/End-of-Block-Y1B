"""Are the two files for the site right? The site checks their format when it reads them, so here we check the content."""

import re

import pandas as pd
import pytest

import export_site
from export_site import draft_steps, event_names, match_list, model_export, player_list, round_name, team_list

HERO_IDS = {f"Hero {n}": n for n in range(1, 19)}


def one_map(bans=2, amber=1, **changes):
    """One row of maps.csv. Team 1 picks heroes 1 to 6 and team 2 heroes 7 to 12. The bans are heroes 13 and up."""
    row = {"series_uid": "s", "map_number": 1, "winner": 2, "team2_side": "amber" if amber == 2 else "sapphire"}
    for team, first_ban in ((1, 13), (2, 13 + bans)):
        row |= {f"t{team}_hero{n}": f"Hero {6 * (team - 1) + n}" for n in range(1, 7)}
        row[f"t{team}_bans"] = ";".join(f"Hero {n}" for n in range(first_ban, first_ban + bans))
    return row | changes


@pytest.fixture(scope="module")
def real():
    """The real matches and maps, and the ids of the real heroes."""
    return *export_site.load_matches(), {name: hero_id for hero_id, name in export_site.hero_name_lookup().items()}


@pytest.fixture(scope="module")
def model(real):
    return model_export(*real)


@pytest.mark.parametrize("bans, amber", [(2, 1), (2, 2), (3, 1), (3, 2)])
def test_a_draft_starts_with_the_amber_team_and_keeps_the_order_of_the_picks(bans, amber):
    steps = draft_steps(one_map(bans, amber), HERO_IDS)
    assert len(steps) == 12 + 2 * bans and steps[0]["team"] == amber
    heroes = {(action, team): [step["heroId"] for step in steps if (step["action"], step["team"]) == (action, team)]
              for action in ("pick", "ban") for team in (1, 2)}
    assert heroes[("pick", 1)] == [1, 2, 3, 4, 5, 6] and heroes[("pick", 2)] == [7, 8, 9, 10, 11, 12]
    assert heroes[("ban", 1)] + heroes[("ban", 2)] == list(range(13, 13 + 2 * bans))


@pytest.mark.parametrize("missing", [{"t2_hero6": None}, {"t2_bans": None}, {"t1_bans": "Hero 13"}])
def test_a_draft_with_a_missing_hero_is_left_out(missing):
    assert draft_steps(one_map(**missing), HERO_IDS) == []


def test_names_that_the_site_shows():
    assert event_names("69/EU") == ("Shift #69", "EU")
    assert event_names("7/APAC") == ("APAC Shift #7", "APAC")
    assert event_names("Open") == ("Night Shift Open", "EU and NA")
    assert [round_name("69/EU", "Playoffs", left) for left in (2, 1, 0)] == ["qualifier", "challenger match", "final"]
    assert [round_name("Open", "Playoffs", left) for left in (1, 0)] == ["semifinal", "final"]
    assert round_name("Open", "Group A", 1) == "group A"


def test_somebody_who_changed_teams_is_only_in_the_newest_team(tmp_path, monkeypatch):
    monkeypatch.setattr(export_site, "PROCESSED", tmp_path)
    monkeypatch.setattr(export_site, "NAMES_FILE", tmp_path / "names.csv")
    (tmp_path / "names.csv").write_text("account_id,steam_name\n1,null\n2,Bo\n")  # "null" is a name, not a missing one
    (tmp_path / "dlns_teams.csv").write_text("team,last_played,last_lineup_ids\nNew,2026-12-01,1\nOld,2026-01-01,1;2\nGone,2025-01-01,\n")
    players = {player["name"]: (player["teamId"], player["steamId"]) for player in player_list()}
    assert players == {"null": ("new", "76561197960265729"), "Bo": ("old", "76561197960265730")}


def test_every_team_has_a_division_and_its_own_code(real):
    teams = team_list(real[0])
    assert len({team["code"] for team in teams}) == len({team["id"] for team in teams}) == len(teams)
    assert all(re.fullmatch("[A-Z0-9]{2,5}", team["code"]) and team["division"] in ("EU", "NA", "APAC") for team in teams)


def test_every_match_is_finished_and_the_rounds_are_in_order(real):
    """An unfinished match would be on the home page of the site as the next one."""
    matches = match_list(*real)
    assert len({match["id"] for match in matches}) == len(matches)
    for match in matches:
        assert max(match["score"]) == (match["bestOf"] + 1) / 2 > min(match["score"])
        winners = [game["winner"] for game in match["maps"]]
        assert [winners.count(1), winners.count(2)] == match["score"] or len(winners) < sum(match["score"])
        for game in match["maps"]:
            heroes = [step["heroId"] for step in game["steps"]]
            assert game["mapNumber"] <= match["bestOf"] and len(set(heroes)) == len(heroes) in (0, 16, 18)
    for shift in {match["shift"] for match in matches if "#" in match["shift"]}:
        for division in ("EU", "NA", "APAC"):
            rounds = [match["round"] for match in matches if (match["shift"], match["division"]) == (shift, division)]
            assert rounds == ["qualifier", "challenger match", "final"][3 - len(rounds):]


def test_a_match_starts_when_the_deadlock_api_says(real):
    """Liquipedia says 22:30 for this final."""
    assert real[0].set_index("id")["start"]["69-eu-playoffs-r2m1"] == pd.Timestamp("2026-12-16 22:29:29", tz="UTC")


def test_the_chances_on_the_match_pages_are_those_of_the_track_record(real, model):
    """The site shows both, so the favourites that won on the match pages have to be the ones that we counted."""
    winner = {(match["id"], match["team1Id"], match["team2Id"], game["mapNumber"]): game["winner"]
              for match in match_list(*real) for game in match["maps"]}
    games = pd.DataFrame([{"p": game["curve"][-1], "team1_win": winner[tuple(game[key] for key in ("matchId", "team1Id", "team2Id", "mapNumber"))] == 1}
                          for game in model["maps"]])
    record = model["trackRecord"]
    assert len(games) == record["testMaps"] and games["team1_win"].sum() == record["baselineCorrect"]
    assert ((games["p"] >= 0.5) == games["team1_win"]).sum() == record["modelCorrect"]
    assert ((games["p"] - games["team1_win"]) ** 2).mean() == pytest.approx(record["brier"]["model"], abs=0.0002)
    assert all(len(game["curve"]) == len(game["heroIds"]) + 1 >= 13 for game in model["maps"])


def test_a_map_without_bans_on_liquipedia_still_has_its_chance_after_the_draft(real, model):
    matches, maps, hero_ids = real
    without_bans = model_export(matches, maps.assign(t1_bans=None), hero_ids)["maps"]
    assert {len(game["heroIds"]) for game in without_bans} == {12}
    assert [game["curve"][-1] for game in without_bans] == pytest.approx([game["curve"][-1] for game in model["maps"]], abs=0.0001)
