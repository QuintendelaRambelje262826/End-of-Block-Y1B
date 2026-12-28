"""The site has its own copy of the model in TypeScript (web/lib/win-model.ts). This file keeps both the same.

tests/fixtures/model_contract.json has a small made-up model with questions and the answers of win_model.py. This test asks
them to win_model.py, and web/tests/unit/win-model.test.ts asks them to the site. Changed win_model.py on purpose? Write the
answers again, and then change the site until its test passes too:

    uv run python tests/test_model_contract.py
"""

import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1] / "service"))
import win_model  # noqa: E402

CONTRACT_FILE = Path(__file__).parent / "fixtures" / "model_contract.json"
AFTER_FIRST_BANS = "pick1 pick2 pick2 pick1 pick1 pick2 ban2 ban1 pick2 pick1 pick1 pick2 pick2 pick1"
ORDERS = {"2-ban": f"ban1 ban2 {AFTER_FIRST_BANS}".split(), "3-ban": f"ban1 ban2 ban1 ban2 {AFTER_FIRST_BANS}".split()}


def small_model() -> dict:
    """Four made-up teams and 24 heroes."""
    dice = random.Random(2026)
    teams = {}
    for name, strength, maps in (("ants", 1712.4, 40), ("bees", 1655.1, 31), ("crabs", 1498.8, 4), ("ducks", 1390.0, 2)):
        reruns = [round(dice.gauss(strength, 45), 1) for _ in range(25)]
        teams[name] = {"maps": maps, "meetings": {}, "strength": strength, "reruns": reruns}
    teams["ants"]["meetings"] = {"bees": 5}
    teams["bees"]["meetings"] = {"ants": 5, "crabs": 1}
    teams["crabs"]["meetings"] = {"bees": 1}
    return {"modelVersion": "contract", "heroPoints": {str(hero): round(dice.uniform(-13, 11), 1) for hero in range(1, 25)}, "teams": teams}


def questions() -> list[dict]:
    """Every pair of teams, also one that the model doesn't know, with drafts of different lengths."""
    dice = random.Random(7)
    asked = []
    for team1, team2 in (("ants", "bees"), ("bees", "ants"), ("ants", "ducks"), ("crabs", "bees"), ("ducks", "crabs"), ("ants", "never-seen")):
        for form, order in ORDERS.items():
            for done in (0, 1, 5, 11, len(order) - 1, len(order)):
                heroes = dice.sample(range(1, 27), done)  # 25 and 26 are heroes without points
                steps = [{"step": number, "team": int(step[-1]), "action": step[:-1], **({"heroId": heroes[number - 1]} if number <= done else {})}
                         for number, step in enumerate(order, start=1)]
                asked.append({"team1Id": team1, "team2Id": team2, "draft": {"format": form, "steps": steps}})
    return asked


def answer(question: dict) -> dict:
    """What the service would say. It gives every step a heroId, and None for a step that isn't done."""
    steps = [{"heroId": None, **step} for step in question["draft"]["steps"]]
    return win_model.predict(question["team1Id"], question["team2Id"], steps)


def use_model(model: dict) -> None:
    win_model.MODEL = model
    win_model.HERO_POINTS = {int(hero): points for hero, points in model["heroPoints"].items()}


def test_the_model_still_gives_the_answers_of_the_contract(monkeypatch):
    contract = json.loads(CONTRACT_FILE.read_text(encoding="utf-8"))
    monkeypatch.setattr(win_model, "MODEL", win_model.MODEL)  # puts the real model back after this test
    monkeypatch.setattr(win_model, "HERO_POINTS", win_model.HERO_POINTS)
    use_model(contract["model"])
    for case in contract["cases"]:
        assert answer(case["question"]) == case["answer"]


if __name__ == "__main__":
    use_model(small_model())
    cases = [{"question": question, "answer": answer(question)} for question in questions()]
    CONTRACT_FILE.write_text(json.dumps({"model": win_model.MODEL, "cases": cases}) + "\n", encoding="utf-8")
    print(f"Wrote {len(cases)} questions with their answers to {CONTRACT_FILE}")
