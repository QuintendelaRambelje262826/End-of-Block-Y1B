"""The final model in plain Python. Everything it needs is in model.json, made by src/build_model.py.

    chance of team 1 = 1 / (1 + 10 ** ((points of team 2 - points of team 1) / 400))
    points of a team = strength of its players + points of its picked heroes
"""

from __future__ import annotations

import json
from pathlib import Path

MODEL = json.loads((Path(__file__).parent / "model.json").read_text(encoding="utf-8"))
HERO_POINTS = {int(hero): points for hero, points in MODEL["heroPoints"].items()}  # json only has text as keys
# the site hides the chance of a team with fewer than 3 maps, so nobody sees this guess
NEW_TEAM = {"maps": 0, "meetings": {}, "strength": 1500, "reruns": [1500]}
MAX_SUGGESTIONS = 5


def chance(points1: float, points2: float) -> float:
    """The Elo formula: the chance of the team with points1. 100 points more = 64%."""
    return round(1 / (1 + 10 ** ((points2 - points1) / 400)), 4)


def likely_range(team1: dict, team2: dict, draft: dict[int, float], now: float) -> list[float]:
    """We calculated the ratings again 200 times, every time as if other days had been played (see build_model.py).
    In 8 out of 10 of those reruns the chance is between these two numbers. The site refuses a range without `now` in it."""
    chances = sorted(chance(points1 + draft[1], points2 + draft[2]) for points1, points2 in zip(team1["reruns"], team2["reruns"]))
    tenth = len(chances) // 10
    return [min(chances[tenth], now), max(chances[-1 - tenth], now)]


def suggestions(steps: list[dict], points: dict[int, float], now: float) -> list[dict]:
    """The strongest heroes that are still free, for every team whose next step is a pick."""
    open_steps = [step for step in steps if step["heroId"] is None]
    used = {step["heroId"] for step in steps}
    best = sorted((hero for hero in HERO_POINTS if hero not in used), key=HERO_POINTS.get, reverse=True)[:MAX_SUGGESTIONS]

    answer = []
    for team, other in ((1, 2), (2, 1)):
        next_step = next((step for step in open_steps if step["team"] == team), None)
        if next_step is None or next_step["action"] == "ban":
            continue
        own_chance = now if team == 1 else 1 - now
        items = []
        for hero in best:
            after = chance(points[team] + HERO_POINTS[hero], points[other])
            items.append({"heroId": hero, "pTeamMap": after, "delta": round(100 * (after - own_chance), 1)})
        answer.append({"forTeam": team, "when": "now" if next_step is open_steps[0] else "next", "items": items})
    return answer


def predict(team1_id: str, team2_id: str, steps: list[dict]) -> dict:
    """The answer to POST /predict. `steps` is the whole draft order. A step that isn't done yet has heroId None."""
    team1, team2 = MODEL["teams"].get(team1_id, NEW_TEAM), MODEL["teams"].get(team2_id, NEW_TEAM)

    draft = {1: 0.0, 2: 0.0}
    curve = [{"step": 0, "pTeam1Map": chance(team1["strength"], team2["strength"])}]
    for step in steps:
        if step["heroId"] is None:
            break
        if step["action"] == "pick":
            draft[step["team"]] += HERO_POINTS.get(step["heroId"], 0)
        curve.append({"step": step["step"], "pTeam1Map": chance(team1["strength"] + draft[1], team2["strength"] + draft[2])})

    before, now = curve[0]["pTeam1Map"], curve[-1]["pTeam1Map"]
    points = {1: team1["strength"] + draft[1], 2: team2["strength"] + draft[2]}
    return {
        "modelVersion": MODEL["modelVersion"],
        "pTeam1Map": now,
        "rangeTeam1Map": likely_range(team1, team2, draft, now),
        "beforeDraft": {"pTeam1Map": before},
        "reasons": [
            {"label": "Player ratings", "points": round(100 * (before - 0.5), 1)},
            {"label": "Draft so far", "points": round(100 * (now - before), 1)},
        ],
        "dataCounts": {"team1Maps": team1["maps"], "team2Maps": team2["maps"], "meetings": team1["meetings"].get(team2_id, 0)},
        "draftCurve": curve,
        "suggestions": suggestions(steps, points, now),
    }
