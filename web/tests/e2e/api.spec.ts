import { expect, test } from "@playwright/test";

/** The route handlers of build brief section 5, against the production build with the sample data. */

test("GET /api/teams and /api/teams/[id]", async ({ request }) => {
  const teams = await request.get("/api/teams");
  expect(teams.ok()).toBe(true);
  const codes = (await teams.json()).map((t: { code: string }) => t.code);
  expect(codes).toHaveLength(12);
  expect(codes[0]).toBe("BRL");

  const team = await request.get("/api/teams/brass-lanterns");
  expect((await team.json()).roster).toHaveLength(6);
  expect((await request.get("/api/teams/nobody")).status()).toBe(404);
});

test("GET /api/matches with and without a status", async ({ request }) => {
  const upcoming = await (await request.get("/api/matches?status=upcoming")).json();
  expect(upcoming.map((m: { id: string }) => m.id)).toEqual(["sample-shift-67-semifinal"]);
  expect((await request.get("/api/matches?status=live")).status()).toBe(400);
  const detail = await (await request.get("/api/matches/sample-shift-67-semifinal")).json();
  expect(detail.match.maps[0].steps).toHaveLength(18);
  expect((await request.get("/api/matches/nope")).status()).toBe(404);
});

test("POST /api/predict answers any two teams, and refuses a broken question", async ({ request }) => {
  const question = { team1Id: "brass-lanterns", team2Id: "velvet-syndicate", draft: { format: "3-ban", steps: [] } };
  const answer = await request.post("/api/predict", { data: question });
  expect(answer.status()).toBe(200);
  expect((await answer.json()).pTeam1Map).toBeCloseTo(0.5785, 4);
  // A team the model doesn't know has no maps, so the page says there is not enough data.
  for (const team2Id of ["someone-else", "constructor"]) {
    const unknown = await request.post("/api/predict", { data: { ...question, team2Id } });
    expect((await unknown.json()).dataCounts.team2Maps).toBe(0);
  }

  const tooManySteps = Array.from({ length: 19 }, (_, i) => ({ step: 1 + (i % 18), team: 1, action: "ban" }));
  for (const [data, status] of [
    ["not json", 400],
    [{ ...question, team2Id: question.team1Id }, 400],
    [{ ...question, draft: { format: "3-ban", steps: tooManySteps } }, 400],
    [{ ...question, padding: "x".repeat(20_000) }, 413],
  ] as const) {
    expect((await request.post("/api/predict", { data, headers: { "content-type": "application/json" } })).status()).toBe(status);
  }
});
