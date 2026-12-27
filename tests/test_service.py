"""Does the service answer the site correctly? These tests ask it real questions, like the site does."""

import pytest
from fastapi.testclient import TestClient

from main import app
from player_ratings import chance
from win_model import HERO_POINTS, MODEL, likely_range

client = TestClient(app)
BEST = max(HERO_POINTS, key=HERO_POINTS.get)
ORDER = [(1, "ban"), (2, "ban"), (1, "pick"), (2, "pick"), (2, "pick"), (1, "pick")]
LONG_ORDER = [(1, "ban"), (2, "ban")] * 2 + [(1, "pick"), (2, "pick"), (2, "pick"), (1, "pick"), (1, "pick"), (2, "pick"),
              (2, "ban"), (1, "ban"), (2, "pick"), (1, "pick"), (1, "pick"), (2, "pick"), (2, "pick"), (1, "pick")]


def ask(heroes=(), team1="melee-creeps", team2="abrahams", order=ORDER):
    """Ask the service for a chance, with these heroes already banned and picked, in the order of the draft."""
    steps = [{"step": i + 1, "team": team, "action": action, **({"heroId": heroes[i]} if i < len(heroes) else {})}
             for i, (team, action) in enumerate(order)]
    question = {"team1Id": team1, "team2Id": team2, "bestOf": 3, "mapNumber": 1, "draft": {"format": "2-ban", "steps": steps}}
    answer = client.post("/predict", json=question)
    assert answer.status_code == 200
    return answer.json()


def test_without_a_draft_the_chance_comes_from_the_strengths():
    answer = ask()
    teams = MODEL["teams"]
    assert answer["pTeam1Map"] == pytest.approx(chance(teams["melee-creeps"]["strength"], teams["abrahams"]["strength"]), abs=0.0001)
    assert answer["pTeam1Map"] == answer["beforeDraft"]["pTeam1Map"]


def test_turning_the_teams_around_turns_the_chance_around():
    assert ask()["pTeam1Map"] + ask(team1="abrahams", team2="melee-creeps")["pTeam1Map"] == pytest.approx(1)


def test_a_strong_pick_helps_and_a_ban_does_not():
    banned = ask([BEST])
    picked = ask([13, 2, BEST])
    assert banned["pTeam1Map"] == banned["beforeDraft"]["pTeam1Map"]
    assert picked["pTeam1Map"] > picked["beforeDraft"]["pTeam1Map"]
    assert [point["step"] for point in picked["draftCurve"]] == [0, 1, 2, 3]


def test_the_reasons_add_up_to_the_chance():
    """50% plus the points of all reasons is the chance. 0.11 is what rounding can change."""
    answer = ask([13, 2, BEST])
    assert 50 + sum(reason["points"] for reason in answer["reasons"]) == pytest.approx(100 * answer["pTeam1Map"], abs=0.11)


def test_the_likely_range_contains_the_chance():
    low, high = ask([13, 2, BEST])["rangeTeam1Map"]
    assert 0 <= low <= ask([13, 2, BEST])["pTeam1Map"] <= high <= 1


def test_the_likely_range_contains_the_chance_when_no_rerun_does():
    """The site refuses an answer with a range that leaves out the chance itself."""
    equal = {"reruns": [1500] * 10}
    assert likely_range(equal, equal, {1: 0, 2: 0}, now=0.6) == [0.5, 0.6]
    assert likely_range(equal, equal, {1: 0, 2: 0}, now=0.4) == [0.4, 0.5]


def test_suggestions_are_free_heroes_for_teams_that_pick_next():
    assert ask()["suggestions"] == []
    now, later = sorted(ask([BEST, 2])["suggestions"], key=lambda s: s["when"] != "now")
    assert (now["forTeam"], now["when"], later["forTeam"], later["when"]) == (1, "now", 2, "next")
    assert BEST not in [item["heroId"] for item in now["items"]]


def test_the_strongest_free_heroes_are_suggested_first():
    now = next(s for s in ask([BEST, 2])["suggestions"] if s["when"] == "now")
    free = [hero for hero in sorted(HERO_POINTS, key=HERO_POINTS.get, reverse=True) if hero not in (BEST, 2)]
    assert [item["heroId"] for item in now["items"]] == free[:5]


def test_a_finished_draft_counts_every_pick_and_no_ban():
    """All 18 steps of the longest draft are done. The first hero is the first step, and so on."""
    heroes = sorted(HERO_POINTS)[:18]
    answer = ask(heroes, order=LONG_ORDER)
    points = {1: MODEL["teams"]["melee-creeps"]["strength"], 2: MODEL["teams"]["abrahams"]["strength"]}
    for hero, (team, action) in zip(heroes, LONG_ORDER):
        points[team] += HERO_POINTS[hero] if action == "pick" else 0
    assert answer["pTeam1Map"] == pytest.approx(chance(points[1], points[2]), abs=0.0001)
    assert [point["step"] for point in answer["draftCurve"]] == list(range(19))
    assert answer["suggestions"] == []


def test_the_gain_of_a_suggestion_is_for_the_team_that_picks():
    """The chance in the answer is about team 1. For team 2 the gain has to be counted from 1 - that chance."""
    answer = ask([13, 2])
    own_chance = {1: answer["pTeam1Map"], 2: 1 - answer["pTeam1Map"]}
    for suggestion in answer["suggestions"]:
        for item in suggestion["items"]:
            gain = 100 * (item["pTeamMap"] - own_chance[suggestion["forTeam"]])
            assert item["delta"] == pytest.approx(gain, abs=0.06)


def test_an_unknown_team_has_no_maps():
    assert ask(team1="never-seen")["dataCounts"]["team1Maps"] == 0
    assert ask()["dataCounts"]["team1Maps"] > 0


def test_the_track_record_adds_up():
    record = client.get("/track-record").json()
    assert sum(b["maps"] for b in record["calibration"]) == record["testMaps"]
    assert sum(b["favouriteWon"] for b in record["calibration"]) == record["modelCorrect"]
