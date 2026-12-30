# Who made what, and what a person still has to decide

The hackathon allows AI for code only: "Any (suspected) use of AI for assets, UI, art, etc. will lead to
disqualification" ([rules](https://hackathon.dlns.gg/#rules)). This page is our honest list for that rule.

## What is on the site now (29 December 2026)

| Part | Made by | Licence or terms |
|---|---|---|
| Layout, colours, sizes, the way chances are drawn | **Proposed by Claude, chosen by Quinten** from four options on 16 December ([options.md](options.md)) | Ours |
| Code of the site | Written by Claude Code for Quinten | Ours |
| Texts on the site | Written by Claude Code for Quinten | Ours |
| Charts (win chance per step, track record) | Drawn by our code from the data, in HTML and CSS. Their look is part of the first row | Ours |
| Hero portraits, hero icons, rank badges | Valve, loaded from the [Deadlock API](https://deadlock-api.com/) while the site runs. Not in Git | Valve's property |
| Font: Inter | [The Inter Project Authors](https://github.com/rsms/inter) | SIL Open Font License 1.1 |
| Team names, matches, drafts, results | [Liquipedia](https://liquipedia.net/deadlock), corrected by us | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| Player statistics, ranked win rates | [Deadlock API](https://deadlock-api.com/) | Community project, not endorsed by Valve |

There are no pictures made by AI on the site. On 28 December we removed the small logo, the search icons, the swap
arrows and the sort arrow, because Claude had drawn those. On 29 December we replaced the last four SVG drawings (the two
charts, a dash in a legend and the line through a banned hero) by HTML and CSS. `web/tests/e2e/code-only.spec.ts` checks
that the site has no pictures of its own.

The first design, which Claude proposed, did have a logo and icons that Claude drew. On 29 December Quinten asked to take
the files that show them out of the project: two screenshots, a preview, the sources of the four options and a file of the
design skill. They are not in the entry. We don't hide them: they are still in the
[Git history](https://github.com/QuintendelaRambelje262826/End-of-Block-Y1B/tree/ba128d4/design), and the texts about that design are still in this folder.

## How the rule is explained

Quinten got this explanation and passed it on, on 29 December 2026:

> Rule #6 includes anything that's not code. Assets, UI and art is not an exhaustive list.
> Html/css/js would count as code. Images, backgrounds, etc. would be UI

Still to add here: who said it, and a link or a screenshot.

What it means for the table above:

* **Layout, colours and charts:** these are HTML, CSS and JavaScript, so they count as code.
* **Pictures:** all from Valve, none made by AI.
* **Texts on the site: still open.** A text is not code, and "anything that's not code" can include it. The safe way is
  that a person writes the texts again. When that is done, change the row in the table: who did it, and when.
* **READMEs and other documentation: still open** for the same reason. Claude wrote part of the main
  README, the READMEs in `web/` and the files in this folder, and changed parts of `service/README.md`.
  On 30 December it also wrote notebooks 7 and 8 and the parts about those iterations in `iterations/README.md`.

## If a person wants to change the look

You don't have to fill this in. It is a list of the parts you can change, with a sketch or a Figma link if you have one.
What stays as it is, stays "proposed by Claude, chosen by Quinten".

| Decision | What it is now | Where in the code | Your choice | By and when |
|---|---|---|---|---|
| Background, panels, lines, text colours | Dark blue grey, light text | `web/app/globals.css` | | |
| Colour and pattern of team 1 and team 2 | Blue, and orange with stripes | `web/app/globals.css` | | |
| Font and the five text sizes | Inter, 13 to 56 pixels | `web/app/layout.tsx`, `globals.css` | | |
| Name and top bar, with or without a logo | Text only | `web/components/TopBar.tsx` | | |
| Home page: which blocks, in which order | Teams, chance, draft, heroes, comparison, track record | `web/components/predict/PredictView.tsx` | | |
| How the win chance is shown | Two numbers, a bar, a sentence, 20 squares | `web/components/predict/WinChanceCard.tsx` | | |
| The draft board | Two rows of six portraits, bans below | `web/components/predict/DraftBoard.tsx` | | |
| The chart of the draft | Steps around a line at 50% | `web/components/predict/SwingChart.tsx` | | |
| Team page | Portraits, two lists of bans, a line of results | `web/app/teams/[id]/page.tsx` | | |
| Match page | One panel per map | `web/app/matches/[id]/page.tsx` | | |
| Lists of teams, matches and heroes | Tables | `web/app/teams`, `web/app/matches`, `web/components/HeroTable.tsx` | | |
| Track record | Two bars and a chart with dots | `web/components/TrackRecordPanel.tsx` | | |
| Corners, borders, space between panels | Corners of 4 pixels, no borders | `web/app/globals.css` | | |

Limits that every choice has to respect:

* Text needs a contrast of at least 4.5 to 1 with its background, large text 3 to 1
  ([WCAG 2.2, 1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum)).
* Never use only colour to tell the teams apart ([WCAG 2.2, 1.4.1](https://www.w3.org/TR/WCAG22/#use-of-color)).
* It has to work on a phone of 390 pixels wide.
* No logos of Valve or Night Shift.

---

Written with the assistance of Claude Opus 5.6 (Anthropic, 2026).
