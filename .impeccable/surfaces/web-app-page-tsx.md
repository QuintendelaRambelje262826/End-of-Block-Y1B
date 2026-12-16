---
version: 1
slug: "web-app-page-tsx"
primary_target: "web/app/page.tsx"
related_targets: []
---

# Surface brief: Predict page (web/app/page.tsx)

## Scope and visitor mode

The Predict page of DLNS Predictor, the site's main screen. Mode: Operate (a working
screen). Build path: code-led.

## Audience, job and proof

* Audience: DLNS viewers following a match on stream, often on a phone during the draft;
  also hackathon judges.
* Job: see who is favoured, by how much and why, and follow how each ban and pick moves the
  map win chance; change teams, format and heroes to explore.
* Proof: real DLNS match history, Deadlock API hero and rank data, and the model's track
  record against the 64% "team 1 always wins" baseline.
* Constraints: Next.js in web/, WCAG 2.2 AA, 390px phones, no betting words, must not look
  like an official SLMN.GG, DLNS or Valve product. Full spec: design/build-brief.md.

## Chosen direction and memorable moment

The category standard, a clean dark scoreboard, played straight, with the Live Desk draft
block from option C. The memorable moment is the draft block: picking a hero moves the win
chance, the step chart and the hero strip at once.

## Unresolved decisions

Team colour convention (game side amber for team 1, or keep blue), the DLNS 3-ban order, the
model's range and per-step output, a live draft feed versus the draft simulator, and the
name approval. See design/build-brief.md section 16.

## Direction contract

THESIS: One idea: who is favoured in this DLNS match, by how much, and how the draft is moving
it, said in plain words and checked against the model's track record. It refuses the category's
hype "odds" banner with decimals and a probability shown as a certainty.

OWN-WORLD: Clean dark scoreboard. Ground #0e1116, sections #161b22, tiles #1c222b, empty slots
#12161c, text #e6edf3 and #9aa4b2, Team 1 blue #338ced, Team 2 orange #e76624 with a diagonal
hatch, Inter at five sizes (13, 15, 18, 28, 56), one 4px radius, tone steps instead of
outlines, no motion beyond hover and focus.

STORY: The viewer reads the series win chance and the plain sentence, sees the underdog's
chance and the reasons, follows or simulates the draft step by step, and checks how far the
model can be trusted before believing the number.

FIRST VIEWPORT: Top bar with wordmark, navigation and data label; match header with Team 1 and
Team 2 selects, swap and Bo1/Bo3/Bo5; then the prediction card: both teams left and right,
the series chances at 56px, the split bar, the frequency sentence, the 20-cell strip, the
underdog line and three tiles (map chance with range, why, data behind it). The draft block
starts directly below.

FORM: The canon card (the category standard, chosen by the user over the roll's candidate 5,
subway wayfinding), with the draft block of grounded candidate 2 (the Live Desk broadcast
language: team rows, on-the-clock panel, step chart with a per-step hero strip, suggestions).
seed: 459ac16c867afea9

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
