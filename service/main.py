"""The prediction service for the site.

Run it on your own computer, from the project folder:  uv run uvicorn main:app --app-dir service
Then open http://localhost:8000/docs to try it, and start the site with MODEL_URL=http://localhost:8000
"""

from __future__ import annotations

from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel, Field

from win_model import MODEL, predict

app = FastAPI(title="Deadlock Night Shift win predictor")


class Step(BaseModel):
    step: int
    team: Literal[1, 2]
    action: Literal["ban", "pick"]
    heroId: int | None = None


class Draft(BaseModel):
    steps: list[Step] = Field(max_length=18)


class Question(BaseModel):
    """The site also sends matchId, bestOf and mapNumber. The model doesn't need them, so they are ignored."""
    team1Id: str
    team2Id: str
    draft: Draft


@app.get("/")
def home() -> dict:
    return {"modelVersion": MODEL["modelVersion"], "teams": len(MODEL["teams"])}


@app.post("/predict")
def predict_map(question: Question) -> dict:
    return predict(question.team1Id, question.team2Id, [step.model_dump() for step in question.draft.steps])


@app.get("/track-record")
def track_record() -> dict:
    return MODEL["trackRecord"]


@app.get("/teams")
def teams() -> list[dict]:
    """Which team ids we know. The site has to use the same ones."""
    return [{"id": team_id, "name": team["name"], "maps": team["maps"], "strength": team["strength"]}
            for team_id, team in MODEL["teams"].items()]
