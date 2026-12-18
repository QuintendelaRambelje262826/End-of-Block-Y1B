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

test("POST /api/predict validates the body and says why it has no answer", async ({ request }) => {
  expect((await request.post("/api/predict", { data: "not json", headers: { "content-type": "application/json" } })).status()).toBe(400);
  expect((await request.post("/api/predict", { data: { team1Id: "a", team2Id: "a" } })).status()).toBe(400);

  const body = { team1Id: "brass-lanterns", team2Id: "velvet-syndicate", bestOf: 3, mapNumber: 1, draft: { format: "3-ban", steps: [] } };
  const tooMany = Array.from({ length: 19 }, (_, i) => ({ step: 1 + (i % 18), team: 1, action: "ban" }));
  expect((await request.post("/api/predict", { data: { ...body, draft: { format: "3-ban", steps: tooMany } } })).status()).toBe(400);
  expect((await request.post("/api/predict", { data: { ...body, padding: "x".repeat(20_000) } })).status()).toBe(413);
  const ok = await request.post("/api/predict", { data: body });
  expect(ok.status()).toBe(200);
  expect((await ok.json()).pTeam1Map).toBeCloseTo(0.581, 6);

  const unknownPair = await request.post("/api/predict", { data: { ...body, team2Id: "someone-else" } });
  expect(unknownPair.status()).toBe(503);
  expect(await unknownPair.json()).toEqual({ error: "model_unavailable", detail: "no_pair" });
});
