---
version: 1
slug: "web-app-teams-id-page-tsx"
primary_target: "web/app/teams/[id]/page.tsx"
related_targets: ["web/app/teams/page.tsx"]
---

# Surface brief: team page (web/app/teams/[id]/page.tsx)

## Scope and visitor mode

One page per DLNS team, reached from the Teams list, match pages and the Predict page. Mode: Operate.
Build path: code-led. Related: the Teams list (web/app/teams/page.tsx).

## Audience, job and proof

* Audience: DLNS viewers sizing up a team before or during its match, often on a phone next to the
  stream; hackathon judges exploring the data.
* Job: see how this team drafts, how strong it is now, what it played lately and who plays for it, and
  jump to its next match's prediction.
* Proof: DLNS drafts and results (DLNS only, every rate with its map count), Deadlock API ranks.
* Constraints: inherits DESIGN.md and the Predict page's components. Team colours belong to team 1 and
  team 2 of a match, so a team on its own page is drawn in ink.

## Chosen direction and memorable moment

Draft fingerprint, chosen by the user on 18 Dec 2026 from a surface roll. The memorable moment: the
team's most picked heroes as a row of full-size hero cards with maps played and won under each, read
like the team's half of a draft board.

## Unresolved decisions

The season start for "this season" counts (Person A, question 3 in web/data/README.md).

## Direction contract

THESIS: A team page that answers how this team drafts and how good it is now, from DLNS drafts, in counts
that carry their sample sizes. It refuses the category default of a logo banner over a list of trophies.

OWN-WORLD: The site's scoreboard: ground, surface sections, raised tiles, ink and muted text, Inter at the
five sizes, one 4px radius, tone steps instead of outlines. Hero card art is the page's colour; the team
itself is ink, never blue or orange outside a match.

STORY: The viewer sees what the team picks, what it bans and what opponents ban against it, then its rating,
record and matches in order, its next match with a link to the prediction, and its players.

FIRST VIEWPORT: Top bar; a header section with the team name at 28px, its code badge in ink, division, DLNS
rating with rank, and match and map records; then the draft fingerprint section: "Most picked" as six hero
cards at 280:380 with "11 maps, won 7 (64%)" under each, and the start of the "Bans most" and "Banned
against them" rows as struck greyscale icons with "banned in 9 of 30 maps".

FORM: Draft fingerprint, fourth on my ordered list of seven structures. Signature move: the fingerprint rows,
picks as cards and bans as struck icons, taken from the draft board. Raises: from the streaming wall, the
hero art is the page's colour and the numbers stay visible; from the transit diagram, the team's matches
read as one ordered line; from the reference page, every rate shows its sample size. seed:ed5bc39b26471ef9

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
