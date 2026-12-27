"""Are the two files for the site right? The site checks their format when it reads them, so here we check the content."""

import re

import pandas as pd
import pytest

import export_site
from export_site import (bracket_rounds, draft_steps, event_names, finished_matches, match_list, model_export, player_list,
                         read_names, round_name, start_time, team_list, written_from_other_side)

HERO_IDS = {f"Hero {n}": n for n in range(1, 19)}
ROUNDS = ["qualifier", "challenger match", "final"]
SITE_ORDERS = {  # DEFAULT_ORDERS in web/lib/draft.ts
    2: "ban1,ban2,pick1,pick2,pick2,pick1,pick1,pick2,ban2,ban1,pick2,pick1,pick1,pick2,pick2,pick1",
    3: "ban1,ban2,ban1,ban2,pick1,pick2,pick2,pick1,pick1,pick2,ban2,ban1,pick2,pick1,pick1,pick2,pick2,pick1",
}


def one_map(bans=2, amber=1, **changes):
    """One map of load_maps(). Team 1 picks heroes 1 to 6 and team 2 heroes 7 to 12. The bans are heroes 13 and up."""
    row = {"series_uid": "s", "map_number": 1, "winner": 2, "amber": amber}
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
    order = SITE_ORDERS[bans] if amber == 1 else SITE_ORDERS[bans].translate(str.maketrans("12", "21"))
    assert ",".join(f"{step['action']}{step['team']}" for step in steps) == order
    assert [step["step"] for step in steps] == list(range(1, len(steps) + 1))
    heroes = {(action, team): [step["heroId"] for step in steps if (step["action"], step["team"]) == (action, team)]
              for action in ("pick", "ban") for team in (1, 2)}
    assert heroes[("pick", 1)] == [1, 2, 3, 4, 5, 6] and heroes[("pick", 2)] == [7, 8, 9, 10, 11, 12]
    assert heroes[("ban", 1)] + heroes[("ban", 2)] == list(range(13, 13 + 2 * bans))


@pytest.mark.parametrize("mistake", [
    {"t2_hero6": None}, {"t2_bans": None}, {"t1_bans": "Hero 13"}, {"t1_bans": "Hero 13;Hero 1"},
    {"t1_bans": "Hero 13;Unknown"}, {"t2_hero6": None, "t2_bans": "Hero 15;Hero 16;Hero 17"},
])
def test_a_draft_with_a_missing_or_double_hero_is_left_out(mistake):
    assert draft_steps(one_map(**mistake), HERO_IDS) == []


def test_names_that_the_site_shows():
    assert event_names("69/EU") == ("Shift #69", "EU")
    assert event_names("7/APAC") == ("APAC Shift #7", "APAC")
    assert event_names("Open") == ("Night Shift Open", "EU and NA")
    with pytest.raises(KeyError):
        event_names("New Event")

    assert [round_name("9/EU", "Playoffs", "", left) for left in (2, 1, 0)] == ROUNDS
    assert [round_name("Open", "Playoffs", "", left) for left in (3, 2, 1)] == ["playoffs", "quarterfinal", "semifinal"]
    assert round_name("Open", "Playoffs", "", 0) == "final"
    assert round_name("Open", "Group A", "", 1) == "group A"


def test_a_round_has_its_name_from_liquipedia_unless_it_is_impossible():
    """On the first evening of a Shift, the qualifier is the last round that we know."""
    assert [round_name("70/EU", "Playoffs", name, 0) for name in ("Qualifier", "Challenger", "Finals")] == ROUNDS
    assert round_name("64/NA", "Playoffs", "Finals", 2) == "qualifier"


@pytest.mark.parametrize("listed, round_before, round_after, start", [
    ("2026-12-05 20:00", None, "2026-12-09 21:30", "2026-12-05 20:00"),  # a qualifier can be days before the rest
    ("2026-12-09 23:00", "2026-12-09 20:00", None, "2026-12-09 23:00"),
    ("2026-12-09 21:30", None, "2026-12-09 21:30", "2026-12-09 20:30"),
    ("2026-12-09 20:00", "2026-12-09 20:00", "2026-12-09 21:30", "2026-12-09 21:00"),
    ("2026-01-08 10:00", None, "2027-01-08 10:30", "2027-01-08 09:30"),
    ("2026-01-08 10:00", "2027-01-08 09:30", None, "2027-01-08 10:30"),
    ("2026-12-19 00:30", "2026-12-08 20:00", None, "2026-12-08 21:00"),
])
def test_a_time_on_liquipedia_has_to_fit_the_other_rounds(listed, round_before, round_after, start):
    assert start_time(*map(pd.Timestamp, (listed, round_before, round_after))) == pd.Timestamp(start)


def test_only_a_match_in_a_bracket_has_a_round():
    keys = [("Playoffs", "R2M1"), ("Playoffs", "R12M3"), ("Playoffs", "R3MTP"), ("Playoffs", "M4"), ("Group A", "R2M1")]
    rounds = bracket_rounds(pd.DataFrame(keys, columns=["stage", "bracket_key"]))
    assert rounds.fillna(0).tolist() == [2, 12, 0, 0, 0]


def test_the_maps_are_only_wrong_when_the_loser_has_enough_wins():
    """The third match isn't wrong: there, the leading team gave up."""
    scores = [(1, 0, 1, 1), (3, 1, 2, 1), (3, 1, 0, 2), (3, 2, 1, 1), (1, 1, 1, 2)]
    matches = pd.DataFrame(scores, columns=["bestof", "team1_score", "team2_score", "winner"])
    assert written_from_other_side(matches).tolist() == [True, True, False, False, False]


def test_the_score_of_every_match_on_the_site_is_final():
    """The site would show a match without enough wins as the next match on the home page."""
    matches = pd.DataFrame([
        ("normal", 3, 2, 1, 1, "2026-12-08"),
        ("given up", 3, 0, 1, 2, "2026-12-15 19:00"),
        ("given up by the leading team", 3, 1, 0, 2, "2026-12-08"),
        ("wrong best of", 1, 0, 2, 2, "2026-12-08"),
        ("no best of", None, 2, 1, 1, "2026-12-08"),
        ("still being played", 3, 1, 0, 1, "2026-12-15 21:00"),
        ("just finished", 1, 1, 0, 1, "2026-12-15 20:00"),
    ], columns=["name", "bestof", "team1_score", "team2_score", "winner", "start"]).astype({"start": "datetime64[us]"})
    finished = finished_matches(matches, pd.Timestamp("2026-12-16 02:00")).set_index("name")
    assert finished[["bestof", "team1_score", "team2_score"]].T.to_dict("list") == {
        "normal": [3, 2, 1], "given up": [3, 0, 2], "given up by the leading team": [3, 1, 2], "wrong best of": [3, 0, 2],
        "no best of": [3, 2, 1], "just finished": [1, 1, 0]}


def test_every_player_is_only_in_their_newest_team(tmp_path, monkeypatch):
    files = {
        "steam.csv": "account_id,steam_name\n1,null\n2,Bo\n3,Bo2\n4,joke\n6,Al\n7,Cy\n",  # "null" is a name, not a missing one
        "ours.csv": "account_id,name\n3,Bo\n4,\n",  # Bo has two accounts, and we don't show the name of player 4
        "dlns_teams.csv": "team,last_lineup_ids\nNew,1;3\nOld,1;2;4;5;6;7\nGone,\n",
        "map_players.csv": "match_id,team,account_id\n9,Not on the site,6\n8,New,1\n8,New,3\n"
                           "7,Old,1\n7,Old,2\n7,Old,4\n7,Old,6\n7,Old,7\n",
    }
    for name, text in files.items():
        (tmp_path / name).write_text(text)
    monkeypatch.setattr(export_site, "PROCESSED", tmp_path)
    monkeypatch.setattr(export_site, "NAMES_FILE", tmp_path / "steam.csv")
    monkeypatch.setattr(export_site, "OUR_NAMES_FILE", tmp_path / "ours.csv")
    assert [tuple(player.values()) for player in player_list()] == [
        ("null", "new", "76561197960265729"), ("Bo", "new", "76561197960265731"), ("Cy", "old", "76561197960265735")]


def test_our_list_stops_with_an_error_when_an_account_id_is_missing(tmp_path):
    """Otherwise all ids become text, and then the site has only Steam names."""
    (tmp_path / "ours.csv").write_text("account_id,name\n3,Bo\n,Al\n")
    with pytest.raises(ValueError):
        read_names(tmp_path / "ours.csv")


def test_nobody_is_on_the_site_twice_or_without_a_name():
    players = player_list()
    assert all(player["name"].strip() for player in players)
    assert len({player["steamId"] for player in players}) == len({player["name"] for player in players}) == len(players)


def test_every_team_has_a_division_and_its_own_code(real):
    teams = team_list(real[0])
    assert len({team["code"] for team in teams}) == len({team["id"] for team in teams}) == len(teams)
    for team in teams:
        assert re.fullmatch("[A-Z0-9]{2,3}", team["code"]) and team["division"] in ("EU", "NA", "APAC"), team


def test_every_match_is_complete_and_the_rounds_are_in_order(real):
    matches = match_list(*real)
    assert len({match["id"] for match in matches}) == len(matches)
    for match in matches:
        assert max(match["score"]) == (match["bestOf"] + 1) / 2 > min(match["score"]), match["id"]
        winners = [game["winner"] for game in match["maps"]]
        assert [winners.count(1), winners.count(2)] == match["score"] or len(winners) < sum(match["score"]), match["id"]
        assert all(game["mapNumber"] <= match["bestOf"] for game in match["maps"]), match["id"]
    for shift, division in {(match["shift"], match["division"]) for match in matches if "#" in match["shift"]}:
        rounds = [match["round"] for match in matches if (match["shift"], match["division"]) == (shift, division)]
        assert rounds == [name for name in ROUNDS if name in rounds], (shift, division)


def test_the_shifts_are_in_order(real):
    """When this fails, these matches have a wrong date on Liquipedia, like the old year in January. Anyone can correct it."""
    shifts = real[0][real[0]["shift"].str.contains("#")]
    number = shifts["shift"].str.split("#").str[1].astype(int)
    lowest_after_it = number[::-1].groupby(shifts["division"]).cummin()[::-1]
    assert list(shifts["id"][number > lowest_after_it]) == []


@pytest.mark.parametrize("match, start", [
    ("69-eu-playoffs-r2m1", "2026-12-16 22:29:29"),  # 22:30 on Liquipedia
    ("67-na-playoffs-r1m1", "2026-12-03 01:41:00"),  # the API knows the first map, but with the heroes of the teams swapped
    ("39-eu-playoffs-r1m1", "2026-05-20 20:00:00"),  # the match id on Liquipedia is another game, twelve hours later
    ("65-eu-playoffs-r2m1", "2026-11-18 23:04:37"),  # the API only knows map 2, that began an hour later
    ("trolli-open-na-playoffs-r2m1", "2025-10-19 18:13:12"),  # not in the API: one hour after the last semifinal
    ("34-na-playoffs-r2m1", "2026-04-16 02:00:00"),  # not in the API, and on Liquipedia it is a day before the first round
    ("open-group-a-r1m3", "2026-05-30 20:45:00"),  # not in the API: the losers of a group can play later than the winners
])
def test_a_match_starts_when_the_deadlock_api_says(real, match, start):
    assert real[0].set_index("id")["start"][match] == pd.Timestamp(start, tz="UTC")


def test_the_drafts_are_those_of_the_deadlock_api(real):
    """On Liquipedia, the two teams are swapped on some maps, and on a few maps one hero is wrong."""
    _, maps, hero_ids = real
    drafts = 0
    for game in maps[maps["api_winners"].notna()].to_dict("records"):
        steps = draft_steps(game, hero_ids)
        if steps:
            for team, heroes in ((game["winner"], game["api_winners"]), (3 - game["winner"], game["api_losers"])):
                picks = {step["heroId"] for step in steps if step["action"] == "pick" and step["team"] == team}
                assert picks == {hero_ids[hero] for hero in heroes}, game["map_uid"]
            assert (steps[0]["team"] == game["winner"]) == (game["api_side"] == "amber"), game["series_uid"]
            drafts += 1
    assert drafts > 400


def test_the_winner_of_a_match_is_right_when_its_map_is_written_from_the_other_side(real):
    match = next(match for match in match_list(*real) if match["id"] == "27-eu-playoffs-r1m1")
    assert (match["team1Id"], match["score"], match["maps"][0]["winner"]) == ("leviathan", [1, 0], 1)


def test_the_chances_on_the_match_pages_are_those_of_the_track_record(real, model):
    """The site shows both, so the favourites that won on the match pages have to be the ones that we counted."""
    winners = {(match["id"], match["team1Id"], match["team2Id"], game["mapNumber"]): game["winner"]
               for match in match_list(*real) for game in match["maps"]}
    results = [(game["curve"][-1], winners[game["matchId"], game["team1Id"], game["team2Id"], game["mapNumber"]] == 1)
               for game in model["maps"]]
    games = pd.DataFrame(results, columns=["p", "team1_win"])
    record = model["trackRecord"]
    assert len(games) == record["testMaps"], "did the script leave out a match, because it isn't finished?"
    assert games["team1_win"].sum() == record["baselineCorrect"]
    assert ((games["p"] >= 0.5) == games["team1_win"]).sum() == record["modelCorrect"]
    # not exactly the same, because two of these maps have wrong heroes on Liquipedia, and the model uses those
    assert ((games["p"] - games["team1_win"]) ** 2).mean() == pytest.approx(record["brier"]["model"], abs=0.0005)


def test_the_line_of_a_draft_belongs_to_its_steps(real, model):
    steps = {(match["id"], game["mapNumber"]): game["steps"] for match in match_list(*real) for game in match["maps"]}
    for game in model["maps"]:
        draft = steps[game["matchId"], game["mapNumber"]]
        assert game["heroIds"] == [step["heroId"] for step in draft] or (not draft and len(game["heroIds"]) == 12)
        assert len(game["curve"]) == len(game["heroIds"]) + 1 and game["inTestSet"]
        for step, before, after in zip(draft, game["curve"], game["curve"][1:]):
            assert step["action"] == "pick" or before == after, "a ban doesn't change the chance"


def test_the_counts_on_a_match_page_are_the_maps_and_meetings_before_that_day(real, model):
    """A date that is wrong on Liquipedia can give a small difference, but not often."""
    matches = match_list(*real)
    start = {match["id"]: pd.Timestamp(match["start"]) for match in matches}
    different = 0
    for game in model["maps"]:
        earlier = [match for match in matches if start[match["id"]] < start[game["matchId"]] - pd.Timedelta(days=1)]
        teams = [game["team1Id"], game["team2Id"]]
        maps1, maps2 = [sum(len(match["maps"]) for match in earlier if team in (match["team1Id"], match["team2Id"]))
                        for team in teams]
        meetings = sum({match["team1Id"], match["team2Id"]} == set(teams) for match in earlier)
        different += game["dataCounts"] != {"team1Maps": maps1, "team2Maps": maps2, "meetings": meetings}
    assert different < 0.05 * len(model["maps"])


def test_a_map_without_bans_on_liquipedia_still_has_its_chance_after_the_draft(real, model):
    matches, maps, hero_ids = real
    without_bans = model_export(matches, maps.assign(t1_bans=None), hero_ids)["maps"]
    assert {len(game["heroIds"]) for game in without_bans} == {12}
    chances = [game["curve"][-1] for game in model["maps"]]
    assert [game["curve"][-1] for game in without_bans] == pytest.approx(chances, abs=0.0001)
