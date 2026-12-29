<!-- Kept for reference: the sample content every design option showed. The build brief (build-brief.md) is the spec for the real site. Image URLs mentioned below refer to the design canvas (canvas-source/asset_map.json, in the Git history). -->

# Shared content spec v2: the "Predict" page of DLNS Predictor

All four design options show EXACTLY this content, so they differ only in look,
layout, density and the one signature move of their direction. Everything is SAMPLE
DATA with fictional teams and players (hero names, hero art and rank names are real).
Every artboard carries a visible "Sample data" label.

Hero images and rank badges are uploaded already. Their `/_blob/...` URLs are in
`asset_map.json` next to this file: `heroes[].icon` = 128x128 square icon for each of
the 44 heroes, `heroes[].card` = 280x380 portrait card for 16 heroes (haze, seven,
paradox, apollo, infernus, dynamo, venator, celeste, warden, ivy, yamato, bebop,
lady-geist, mcginnis, abrams, kelvin), `rank_badges.rankN` = 512x404 badge for tier
N: 7 Emissary, 8 Oracle, 9 Phantom, 10 Ascendant, 11 Eternus. Use the URLs verbatim.
Every hero image needs alt text (the hero name), unless the hero's name is written
right beside it (then `alt=""`).

## 1. App frame

* App name: **DLNS Predictor** (working name). Subtitle: "Win chances for Deadlock Night Shift matches".
* Navigation, Predict is the current page: Predict, Teams, Heroes, Matches, Track record, About.
* A visible label: **Sample data**.
* Footer: "Fan project for the DLNS hackathon. Not affiliated with Valve or SLMN.GG."
  "Deadlock is a trademark of Valve Corporation. Hero art and rank badges by Valve, via the
  Deadlock API (deadlock-api.com, not endorsed by Valve)."
  "Match history: DLNS on SLMN.GG (dlns.slmn.gg)."
  "Win chances are statistical estimates, not betting advice."
  "Made by [team names], BUas Applied Data Science & AI."
* Never use betting words: no "odds", "bet", "favourite to cash", currency symbols. Say
  "win chance".

## 2. Match context and controls

* DLNS, EU division, Shift #67, Playoffs semifinal, Best of 3, Thu 18 Dec 2026, 21:00 CET.
* Series 0 to 0, Map 1 of 3, draft in progress. Link: "Match page on SLMN.GG".
* Controls (real form elements with labels): Team 1 select (Brass Lanterns), Team 2
  select (Velvet Syndicate), a swap button (icon + aria-label "Swap teams"), format
  choice Bo1 / Bo3 / Bo5 with Bo3 selected.

## 3. Teams

| | Team 1 | Team 2 |
|---|---|---|
| Name | Brass Lanterns | Velvet Syndicate |
| Code | BRL | VLV |
| Logo | none: a monogram badge with the code | same |

Team 1 is always blue (sapphire), Team 2 always orange (amber), everywhere. Never red
versus green. Text is never set in a team colour; a swatch, bar, field or dot beside
the text carries identity, and the name or code is always written too. Team 1 always
sits left or on top, Team 2 right or below.

## 4. The prediction (the reason the page exists)

* **Series (Bo3) win chance: Brass Lanterns 66%, Velvet Syndicate 34%.** Plain words:
  "Brass Lanterns are favoured: they win this series about 2 times in 3."
* 20-cell strip beside or under the series number, captioned "If this series were played
  20 times": 13 cells Brass Lanterns, 7 cells Velvet Syndicate, grouped in fives
  (5 5 3 | 2 5). Velvet Syndicate's cells carry a light diagonal hatch as a non-colour cue.
* Map 1 win chance: Brass Lanterns 61%, Velvet Syndicate 39%. Label: "Slight edge".
  Likely range for map 1: 54% to 68% (draw it as a soft band, never a hard box).
* Underdog line, as readable as the headline: "Velvet Syndicate still win about 1 series
  in 3. Upsets like this happened in 9 of 41 DLNS matches this season."
* Confidence words always come with the number: 50-55% Coin flip, 56-65% Slight edge,
  66-80% Favoured, above 80% Strong favourite.
* Why (map 1, percentage points from an even 50%): DLNS rating gap +6, recent form +2,
  draft so far +3. Before the draft: 58% map, 62% series.
* Data behind it: "46 DLNS maps for Brass Lanterns, 44 for Velvet Syndicate, 4 meetings."
* Whole percentages only, no decimals anywhere on probabilities.

## 5. Live draft board, map 1 (3 bans per team, 18 steps)

Order: ban T1, ban T2, ban T1, ban T2, pick T1, pick T2, pick T2, pick T1, pick T1,
pick T2, ban T2, ban T1, pick T2, pick T1, pick T1, pick T2, pick T2, pick T1.
(The exact DLNS 3-ban order is still to be confirmed; the board must take its order
from data. Older DLNS maps use 2 bans and 16 steps.)
Steps 1 to 12 are done. **Step 13: Velvet Syndicate pick, on the clock.**

| Step | Team | Action | Hero | Brass Lanterns map chance after | Change |
|---|---|---|---|---|---|
| start | | | before the draft | 58% | |
| 1 | BRL | ban | Haze | 58% | ~0 |
| 2 | VLV | ban | Seven | 59% | +1 |
| 3 | BRL | ban | Apollo | 59% | ~0 |
| 4 | VLV | ban | Paradox | 60% | +1 |
| 5 | BRL | pick | Infernus | 61% | +1 |
| 6 | VLV | pick | Celeste | 58% | -3 (biggest swing) |
| 7 | VLV | pick | Warden | 57% | -1 |
| 8 | BRL | pick | Dynamo | 59% | +2 |
| 9 | BRL | pick | Venator | 61% | +2 |
| 10 | VLV | pick | Ivy | 60% | -1 |
| 11 | VLV | ban | Lash | 60% | ~0 |
| 12 | BRL | ban | Vyper | 61% | +1 |
| 13 | VLV | pick | on the clock | | |
| 14-18 | BRL, BRL, VLV, VLV, BRL picks | | empty | | |

So: Brass Lanterns picked Infernus, Dynamo, Venator (3 empty slots) and banned Haze,
Apollo, Vyper. Velvet Syndicate picked Celeste, Warden, Ivy (3 empty slots) and banned
Seven, Paradox, Lash. Hero cards exist for the picked heroes; bans use icons.

* Draft swing chart: Brass Lanterns map chance after each step, start then 1 to 12:
  58, 58, 59, 59, 60, 61, 58, 57, 59, 61, 60, 60, 61. A step-after line (the chance
  only changes at a step), a labelled 50% centre line ("50% even"), Brass Lanterns' half
  above, Velvet Syndicate's below, steps 13 to 18 shown empty. Annotate the biggest
  swing: "Velvet Syndicate pick Celeste, -3". The table above is its table view.
* Suggested picks for Velvet Syndicate now (raise THEIR map chance from 39%):
  Yamato 43% (+4), Bebop 42% (+3), Lady Geist 41% (+2).
* Best answers for Brass Lanterns next: McGinnis +2, Abrams +2, Kelvin +1.

## 6. Hero pool

All 44 heroes from asset_map.json, alphabetical, with a search input (label "Search
heroes") and role filter buttons: All, Brawler, Marksman, Mystic, Healer, Assassin (All
selected). States: available, picked by BRL, picked by VLV, banned. Picked and banned
show a text label or icon plus dimming or greyscale, never colour alone. One hero is
selected and shows its detail: **Yamato**, Assassin. "DLNS: picked in 38 maps, won 21
(55%). Ranked games, Phantom and up (Deadlock API): won 51%." Keep the two scopes
visibly separate.

## 7. Team comparison (one plain `<table>`: Brass Lanterns | stat | Velvet Syndicate)

| Brass Lanterns | Stat | Velvet Syndicate |
|---|---|---|
| 1612 (#3 of 24) | DLNS rating | 1548 (#7 of 24) |
| 14-6 | Matches won-lost | 11-8 |
| 67% (31-15) | Maps won | 57% (25-19) |
| W W L W W | Last 5 matches, newest right | L W W L W |
| Phantom 4 | Average player rank | Oracle 6 |

One sentence explains the rating: "DLNS rating: an Elo-style score from DLNS maps
only. 1500 is average." Form shows W and L as letters with a shape or fill, not colour alone.

Head to head: "Brass Lanterns lead 3-1 in matches, 7-4 in maps." Then the meetings:
20 Nov 2026, Shift #63, Brass Lanterns won 2-1. 23 Oct 2026, Shift #59, Brass Lanterns
won 2-1. 18 Sep 2026, Shift #54, Velvet Syndicate won 2-1. 7 Aug 2026, Shift #48,
Brass Lanterns won 2-0.

## 8. Comfort heroes (most picked this season, DLNS only, sorted by maps played)

* Brass Lanterns: Infernus 11 maps, won 7 (64%). Dynamo 9 maps, won 6 (67%). McGinnis 8 maps, won 4 (50%).
* Velvet Syndicate: Warden 10 maps, won 6 (60%). Ivy 9 maps, won 5 (56%). Lady Geist 7 maps, won 4 (57%).

## 9. Rosters (player name, rank badge image, rank text)

* Brass Lanterns: Lamplight (Eternus 2), Kestrel (Ascendant 3), Morrow (Phantom 5),
  Brassbound (Phantom 2), Fennick (Phantom 1), Oddjob (Oracle 6).
* Velvet Syndicate: Velour (Ascendant 1), Nightjar (Phantom 3), Sable (Oracle 6),
  Quill (Oracle 4), Thistle (Oracle 2), Marlowe (Emissary 6).

## 10. Track record ("How sure is the model?")

* "Tested on 112 maps it had not seen (Sep to Dec 2026): it picked the winner 67% of the
  time (likely range 58% to 75%). Always picking team 1: 64% (55% to 73%)."
* "The ranges overlap, so the model is not clearly better than the baseline yet."
* Brier score, lower is better: model 0.214, always saying 64%: 0.230, coin flip: 0.250.
* Calibration, also drawn as a small chart (predicted vs actual, diagonal "perfect" line,
  dot size = maps, whiskers = range):

| We said | Maps | Favourite actually won | Likely range |
|---|---|---|---|
| 50-60% | 41 | 54% | 39-68% |
| 60-70% | 38 | 66% | 50-79% |
| 70-80% | 23 | 70% | 49-84% |
| 80%+ | 10 | 80% | 49-94% |

* "Ten maps at 70% means 5 to 9 wins is normal."

## Rules for every option

* PAGE artboard: fluid root, `max-width` container, works at phone width (390px):
  sections stack, wide tables scroll in an `overflow-x: auto` box, nav wraps.
* Real `<button>`, `<a href>`, `<select>`/`<input>` with `<label>`, `aria-label` on
  icon-only buttons, `aria-current="page"` on Predict. Inline stroke SVG icons only.
* Text contrast at least 4.5:1 (3:1 only at 24px+ or 18.66px bold). Non-text UI 3:1.
* Charts follow the dataviz rules: thin marks, 2px lines, markers 8px or more, solid
  hairline gridlines, dashed 1.5px reference line, selective labels, legend or direct
  labels, text never in a team colour, a table twin for every chart.
* Impeccable craft floor and the taste tells, enforced: NO kicker or eyebrow label above
  any heading; no tiny tracked uppercase captions (at most two on the page); no section
  numbers except the draft's real step numbers; no gradient text; no glass or blur as
  decoration; no glow on a dark ground; no coloured left or right border accents; no hard
  offset shadows; no monospace labels (tabular figures instead); no 1px-outlined card
  grids (use tone steps and space); one border radius chosen once; about five type sizes,
  far apart; no emoji. Theme the browser surfaces: `::selection`, `:focus-visible`
  rings, `accent-color`, `font-variant-numeric: tabular-nums` in tables.
* Motion only where the option's brief calls for it, wrapped in
  `@media (prefers-reduced-motion: no-preference)`; content visible by default.
* No filler: nothing beyond the content above.
