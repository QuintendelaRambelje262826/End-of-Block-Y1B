---
version: 1
slug: "web-app-matches-id-page-tsx"
primary_target: "web/app/matches/[id]/page.tsx"
related_targets: ["web/app/matches/page.tsx","web/app/predict/[id]/page.tsx"]
---

# Surface brief: match page (web/app/matches/[id]/page.tsx)

## Scope and visitor mode

One page per DLNS match, reached from the Matches list, team pages and the Predict page. Mode: Operate.
Build path: code-led. Shaped directly as an extension of the Predict page, without a roll: it reuses the
match header, the draft rows, the win chance numbers and the head to head. Related: the Matches list
(web/app/matches/page.tsx) and the Predict page per match (web/app/predict/[id]/page.tsx).

## Audience, job and proof

* Audience: viewers looking back at a match or ahead to one; judges checking the model.
* Job: every map's draft and winner; for an upcoming match, the win chance and a way into the Predict page;
  for finished maps the model was not trained on, the chance it gave next to the result.
* Proof: DLNS drafts and results; Person C's export for the chances, shown only for test-set maps, with a
  plain note on every other map saying why it shows none.

## Chosen direction

Inherits the Predict page: team 1 left and team 2 right everywhere, per-map draft rows as on the draft
board, a plain sentence per map with the model's chance and the result, and the head to head.

## Unresolved decisions

Which maps count as the test set: Person C's export marks them (inTestSet).
