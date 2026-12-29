# Build brief: the DLNS Predictor website (Next.js)

> **History, not instructions.** This page describes the first design, which Claude proposed and Quinten chose in
> December 2026, with sample data. The site has changed since then, and the hackathon has a rule about AI. What
> counts now: [../CLAUDE.md](../CLAUDE.md), [who-made-what.md](who-made-what.md) and [../web/README.md](../web/README.md).

| | |
|---|---|
| Owner | Person B (Quinten) |
| Date | 16 December 2026 |
| Deadline | DLNS hackathon, 1 January 2027 |
| Design to build | [chosen/](https://github.com/QuintendelaRambelje262826/End-of-Block-Y1B/tree/ba128d4/design/chosen) (in the Git history): Option A with the draft block from Option C |
| Reference | [Screenshots](https://github.com/QuintendelaRambelje262826/End-of-Block-Y1B/tree/ba128d4/design/chosen/screens) and [preview](https://github.com/QuintendelaRambelje262826/End-of-Block-Y1B/tree/ba128d4/design/chosen) (in the Git history), [design canvas](https://claude.ai/artifact/2qYJmJ6T7pkqBW8JqqzdpP) |
| Background | [PRODUCT.md](PRODUCT.md), [research.md](research.md), [options.md](options.md) |

Everything in the mockups is sample data with fictional teams. This brief says what to build
with real data.

## 1. Goal

A website where DLNS viewers see which team is favoured in a Deadlock Night Shift match, by
how much and why, and how each ban and pick in the draft moves that win chance. It also
shows, honestly, how good the model is compared with the 64% "team 1 always wins" baseline.

**Main user:** a DLNS viewer around 21:00 CET, watching the stream, with this site open on a
phone or second tab during the draft. **Also:** hackathon judges and BUas assessors.

**The site is successful when:**

1. The Predict page works with real DLNS data and Person C's model.
2. Anyone can change the teams, the format and the heroes and see the win chance update:
   the original requirement, "usable depending on what heroes and teams are playing".
3. The model's track record against the 64% baseline is visible.
4. It works on a 390px phone and meets WCAG 2.2 AA.
5. It runs on a public URL before 1 January 2027.

## 2. Scope

| Priority | Pages |
|---|---|
| Must, before the deadline | **Predict** (`/`, fully designed), **Track record** (`/track-record`, reuses the panel), **About** (`/about`: method, sources, disclaimer) |
| Built on 18 December 2026 | Teams, a page per team, Matches, a page per match, a Predict page per open match (`/predict/[id]`), Heroes: from the same components and tokens; surface briefs in `.impeccable/surfaces/` |
| Not now | Accounts, a spoiler-free mode, community votes, live in-game stats, anything that looks like betting |

## 3. Stack: the same as JIJ Werkplezier

| Part | Choice | Why |
|---|---|---|
| Framework | Next.js 16 with the App Router and TypeScript (JIJ runs 16.4.5) | Known from JIJ |
| UI | React 19, Tailwind CSS 4 with the design tokens below as CSS variables | Same as JIJ |
| Font | Inter through `next/font/google` (served from our own domain) | No font request to Google at runtime, simpler CSP |
| Validation | zod 4 schemas for every file from Person A and every response from Person C | Bad data fails loudly, not silently |
| Tests | Vitest (logic), Playwright with `@axe-core/playwright` (end to end and accessibility) | Same as JIJ |
| Tooling | pnpm, ESLint 9 with `eslint-config-next`, Node 22.12 or newer | Same as JIJ |
| Hosting | Vercel (as JIJ) | Free, built for Next.js |

Folder: the app lives in `web/` at the repo root, so Person A's `data/` and Person C's
`model/` can sit beside it.

```
web/
  app/
    layout.tsx            top bar, footer, Inter, tokens
    page.tsx              Predict
    track-record/page.tsx
    about/page.tsx
    api/                  route handlers (section 5)
  components/             one folder per component (section 8)
  lib/
    probability.ts        series chance, wording, confidence words (section 9)
    schemas.ts            zod schemas for all data
    deadlock-api.ts       heroes, ranks, hero stats (cached)
    model.ts              client for Person C's model service
  data/dlns.json          generated from Person A's dataset (section 5)
  scripts/import-data.ts  turns Person A's export into data/dlns.json
  tests/                  Vitest and Playwright
```

Milestone 1 is built: see [web/README.md](../web/README.md). Until `import-data.ts` exists, the
site reads the sample files in `web/data/sample/`.

## 4. How the pieces connect

```
viewer's browser
   |
   v
Next.js site (web/, on Vercel)
   |-- data/dlns.json ........ DLNS teams, matches, drafts, rosters   (Person A)
   |-- MODEL_URL ............. win chances, reasons, track record     (Person C)
   |-- api.deadlock-api.com .. heroes, portraits, ranks, hero stats   (cached, see 12)
```

* **Person A's dataset** comes in at build time. `scripts/import-data.ts` reads their export,
  validates it with zod and writes `web/data/dlns.json`. A rebuild picks up new Shifts.
* **Person C's model** runs as its own small service (a Python FastAPI app fits their code;
  it can be hosted on Vercel's Python runtime, Render or Hugging Face Spaces). The site only
  talks to it through `lib/model.ts` and its own route handlers, so the model can change
  without touching the page.
* **Fallback:** if a live model service is not ready in time, Person C exports a JSON file
  with predictions for the matches in the dataset (including a win chance after every draft
  step). The page works the same; only "change any hero" needs the live service.

## 5. Data contract

These types are the agreement between Person A, Person C and the site. They live in
`lib/schemas.ts` as zod schemas.

```ts
// From Person A (data/dlns.json)
type Team = {
  id: string;                 // SLMN.GG record id
  name: string; code: string; // "Brass Lanterns", "BRL"
  division: "EU" | "NA" | "APAC";
  logoUrl?: string; color?: string;          // only shown as the team's own badge
};
type DraftStep = {
  step: number;               // 1..16 (2 bans each) or 1..18 (3 bans each)
  team: 1 | 2;                // team 1 or team 2 of the match
  action: "ban" | "pick";
  heroId?: number;            // Deadlock API hero id; missing = not done yet
};
type MapResult = {
  mapNumber: number;
  format: "2-ban" | "3-ban";
  steps: DraftStep[];
  winner?: 1 | 2;
};
type Match = {
  id: string; start: string;  // ISO date-time
  division: string; shift: string; round: string;  // "Shift #67", "Playoffs semifinal"
  bestOf: 1 | 3 | 5;
  team1Id: string; team2Id: string;
  score?: [number, number];
  maps: MapResult[];
  slmnUrl?: string;           // the SLMN.GG match page (missing in the sample data)
};
type Player = {
  name: string; teamId: string; steamId?: string;
  rank?: { tier: number; subrank: number };  // filled from the Deadlock API by import-data.ts
};
// data/dlns.json also holds teamStats per team (rating, record, last five, comfort heroes) and
// heroStats per hero (DLNS maps picked and won): see DatasetSchema in web/lib/schemas.ts.

// From Person C's model service (POST /predict)
type Prediction = {
  modelVersion: string;
  pTeam1Map: number;                    // 0..1, the map being drafted
  rangeTeam1Map?: [number, number];     // optional likely range
  pTeam1Series?: number;                // optional: the site derives the series chance (section 9)
  beforeDraft: { pTeam1Map: number; pTeam1Series?: number };
  reasons: { label: string; points: number }[];  // points for team 1, added to 50%
  dataCounts: { team1Maps: number; team2Maps: number; meetings: number };
  draftCurve?: { step: number; pTeam1Map: number }[];  // after each step; step 0 is before the draft
  suggestions?: {
    forTeam: 1 | 2;
    when: "now" | "next";               // now: the team on the clock; next: that team's next step
    items: { heroId: number; pTeamMap?: number; delta: number }[];
  }[];
};

// From Person C (GET /track-record), on the shared time-based test split. Counts, not
// percentages: the site computes accuracy and the 95% Wilson ranges itself.
type TrackRecord = {
  modelVersion: string;
  testMaps: number; testPeriod: string;
  modelCorrect: number;                 // test maps the favourite won
  baselineCorrect: number;              // test maps team 1 won
  brier: { model: number; baseline: number; coinFlip: 0.25 };
  calibration: { from: number; to: number; meanPredicted?: number; maps: number; favouriteWon: number }[];
};  // the bins cover every test map: maps add up to testMaps, wins to modelCorrect
```

**Fallback export.** Without a live service, Person C exports `data/model-export.json`: the track
record, and per map the recorded draft's heroes in step order, team 1's map chance before the
draft and after every step, the likely range for the last step, the reasons before the draft, the
data counts, and suggestions keyed by the number of done steps. A finished map the model was not
trained on carries `"inTestSet": true`: only those maps show the model's chance next to the result on
the match pages. A what-if between two teams (no `matchId`) only uses maps of open matches. The schema is `ModelExportSchema`
in `web/lib/schemas.ts`; `web/data/sample/model-export.json` is a filled-in example.

**Example request and answer** (the sample numbers from the design):

```json
POST {MODEL_URL}/predict
{ "matchId": "rec123", "team1Id": "brass-lanterns", "team2Id": "velvet-syndicate", "bestOf": 3, "mapNumber": 1,
  "draft": { "format": "3-ban", "steps": [ { "step": 1, "team": 1, "action": "ban", "heroId": 13 },
                                         { "step": 2, "team": 2, "action": "ban" } ] } }
  (the request carries every step of the draft order, 16 or 18; done steps have a heroId;
   matchId names the DLNS match and is left out for a what-if between two teams)

200 OK
{ "modelVersion": "elo-heroes-v3", "pTeam1Map": 0.61, "rangeTeam1Map": [0.54, 0.68],
  "pTeam1Series": 0.66, "beforeDraft": { "pTeam1Map": 0.58, "pTeam1Series": 0.62 },
  "reasons": [ { "label": "DLNS rating gap", "points": 6 }, { "label": "Draft so far", "points": 3 },
               { "label": "Recent form", "points": 2 } ],
  "dataCounts": { "team1Maps": 46, "team2Maps": 44, "meetings": 4 },
  "suggestions": [ { "forTeam": 2, "when": "now", "items": [ { "heroId": 27, "pTeamMap": 0.43, "delta": 4 } ] } ] }
```

**Site route handlers** (in `app/api/`):

| Route | Returns | Notes |
|---|---|---|
| `GET /api/heroes` | heroes with id, name, role, portrait URLs | From the Deadlock API, cached for a day |
| `GET /api/teams`, `/api/teams/[id]` | teams, records, form, comfort heroes, roster with ranks | Computed from `data/dlns.json` (`lib/queries.ts`); `404 {"error":"not_found"}` for an unknown id |
| `GET /api/matches`, `/api/matches/[id]` | matches with drafts, and the head to head before the match | `?status=upcoming` or `?status=finished` (`400` otherwise); the list leaves drafts out, the detail has them |
| `POST /api/predict` | `Prediction` | Proxies `MODEL_URL/predict`, 3 second timeout, falls back to the export. `400` for a malformed request; `503 {"error":"model_unavailable","detail":...}` on failure, with `detail` `"unavailable"` (service down) or `"not_covered"` (no win chance for this draft in the export) |
| `GET /api/track-record` | `TrackRecord` | Cached; recomputed when the model changes |

**Mapping hints for Person A** from the SLMN.GG records seen during research:

* Match: `teams` (2 ids), `score_1`, `score_2`, `first_to` (best of = 2 x first_to - 1),
  `start`, `division`, `round`, `sub_event` ("Shift #01"), and `pick_ban_order`, a text like
  "ban1,ban2,pick1,pick2,..." that gives the exact draft order per match. Check what
  `flip_teams` does before trusting the team order.
* Map: `team_1_picks` and `team_2_picks` (6 each), `team_1_bans` and `team_2_bans`, `winner`,
  `replay_code`.
* Hero: `internal_game_id` is the Deadlock API hero id.
* Player: `steam_id` (Steam64). The Deadlock API wants the 32-bit account id:
  `accountId = steam64 - 76561197960265728`.

**Deadlock API endpoints** (checked against its [OpenAPI spec](https://api.deadlock-api.com/openapi.json)):
`GET /v1/assets/heroes?only_active=true` (heroes and portraits), `GET /v1/assets/ranks` (rank
names and badges), `GET /v1/analytics/hero-stats` (ranked win rates),
`GET /v1/players/rank?account_ids=...` (ranks for a whole roster in one call).

## 6. The Predict page, section by section

Build it to match the desktop and phone [screenshots](https://github.com/QuintendelaRambelje262826/End-of-Block-Y1B/tree/ba128d4/design/chosen/screens).

### 6.1 Top bar
Wordmark "DLNS Predictor" with the subtitle, navigation (Predict, Teams, Heroes, Matches,
Track record, About; `aria-current="page"` on the current one), and a data label. The
mockups say "Sample data"; the real site says how fresh the data is, for example
"Data up to Shift #68".

### 6.2 Match header and controls
Title "Team 1 vs Team 2", the match line (division, Shift, round, date and time in the
viewer's time zone), "Best of 3. Series 0 to 0, map 1 of 3", and a link to the SLMN.GG match
page. Controls: Team 1 and Team 2 selects (all DLNS teams; the same team can't be chosen
twice), a swap button (`aria-label="Swap teams"`), and Bo1 / Bo3 / Bo5 as toggle buttons
with `aria-pressed`. The page opens on the next upcoming DLNS match; with none, it asks the
viewer to choose two teams.

### 6.3 Prediction card
* Both teams, team 1 left and team 2 right, with code badges.
* The series win chance for both teams at the largest size (56px), a split bar with a 2px gap,
  team 2's part hatched.
* One plain sentence: "Brass Lanterns are favoured: they win this series about 2 times in 3."
* The 20-cell strip "If this series were played 20 times", grouped in fives, wrapping on phones.
* The underdog sentence, as readable as the headline.
* Three tiles: map win chance with its confidence word and likely range (soft band);
  "Why Brass Lanterns lead" (reasons in points); "What it is based on" (data counts and the
  chance before the draft).
* Announce changes politely: `aria-live="polite"` on the numbers.

### 6.4 Draft block (full width)
* Header "Map 1 draft" and the format line ("3 bans per team, 18 steps. Steps 1 to 12 are done.").
  In a Bo3, a map switcher (Map 1, 2, 3).
* Two team rows, each with 6 pick slots (portrait, name, step) and its bans underneath
  (greyscale portrait with a strike and "Ban, step N").
* The "On the clock" panel between them: step number and which team acts. **The countdown
  ring only appears when a live draft feed exists** (see open decision 4). Without one, it
  shows the step, the team and action, a link to the hero pool, and the simulator's Undo and Reset.
* **Draft simulator, the core interaction:** selecting a hero in the hero pool shows its detail
  with a button such as "Pick Yamato for Velvet Syndicate, step 13"; that fills the current step,
  the model re-predicts, and the whole page updates. Undo and reset buttons. On phones the detail
  sticks to the bottom of the screen while the hero pool is in view.
  This is what makes the site usable for any teams and heroes, live or not.
* Draft order comes from the data: 16 or 18 steps, never hard-coded.

### 6.5 Win chance chart and step strip
Step chart of team 1's map win chance after each step, with a labelled 50% line, team 1's half
above, team 2's half below, steps still to come shaded, and the biggest swing annotated
("Velvet Syndicate pick Celeste, -3"). Under it, a strip with one slot per step: number, hero
icon (struck through for bans), ban or pick, team code, and "Now" at the current step. On
screens under 1120px the chart scrolls sideways with a "Swipe sideways" hint. "Show the draft
as a table" gives the same data as a table. Needs `draftCurve`; without it, show only the
current chance and the table.

### 6.6 Suggested picks
"Best answers for Team 1 next" and "Suggested picks for Team 2 now": three heroes each, with
the chance after the pick and the gain. Needs `suggestions`; hide the block when the model
can't provide them.

### 6.7 Hero pool
Search box with a label, role filter buttons (All, Brawler, Marksman, Mystic, Healer,
Assassin; the roles come from the Deadlock API), and all heroes as buttons (`aria-pressed`
for the selected one). Picked heroes carry the team code, banned ones "Ban" and greyscale:
never colour alone. The selected hero's detail keeps two scopes apart: "DLNS: picked in 38
maps, won 21 (55%)" and "Ranked games, Phantom and up (Deadlock API): won 51%".

### 6.8 Team comparison and head to head
One plain `<table>`: team 1 value, the stat, team 2 value. Rows: DLNS rating with rank, matches
won-lost, maps won, last 5 matches (W and L letters, newest right), average player rank. One
sentence explains the rating. Then the head-to-head total and the list of meetings.

### 6.9 Comfort heroes
Each team's three most picked heroes this season, DLNS only, sorted by maps played, always
with the number of maps.

### 6.10 Rosters
Player names with their rank badge and the rank written out ("Phantom 4").

### 6.11 Track record panel
Accuracy with its likely range next to "always team 1" with its range, the sentence about
whether the ranges overlap, the Brier scores (lower is better), the calibration chart (dot
size = maps, whiskers = range, dashed "perfect" line) with its table, and "Ten maps at 70%
means 5 to 9 wins is normal."

### 6.12 Footer
The disclaimer and sources (section 13).

## 7. Design tokens

From the chosen design. Contrast measured with the WCAG 2.2 formula; the two team colours
pass every check of the dataviz palette validator on the surface colour.

| Token | Value | Use | Contrast |
|---|---|---|---|
| ground | `#0e1116` | Page background | |
| surface | `#161b22` | Sections | |
| raised | `#1c222b` | Tiles, list rows, hero tiles | |
| inset | `#12161c` | Empty slots, steps still to come | |
| line | `#2a313c` | Table rules, chart gridlines, L chips | |
| field-border | `#3a4250` | Inputs and selects | |
| ink | `#e6edf3` | Main text, focus ring | 14.6:1 on surface |
| muted | `#9aa4b2` | Secondary text | 6.9:1 on surface |
| faint | `#8b95a3` | Text in empty slots | 5.7:1 on surface |
| team-1 | `#338ced` | Team 1 marks | text on it `#0b0d10`: 5.7:1 |
| team-2 | `#e76624` | Team 2 marks, always with the hatch | text on it `#0b0d10`: 5.9:1 |

* **Type:** Inter 400, 500, 600 and 700 at five sizes: 13, 15 (body), 18 (section titles),
  28 (secondary numbers) and `clamp(40px, 7vw, 56px)` (the series numbers). Line height 1.5.
  Tabular figures in every table and number column.
* **Shape:** one radius, 4px, everywhere. Sections are separated by tone steps, not outlines.
* **Space:** container max 1280px with `clamp(16px, 3vw, 32px)` side padding; 24px between
  sections; section padding 24px.
* **Team 2 hatch:** `repeating-linear-gradient(45deg, rgb(11 13 16 / .5) 0 2px, transparent 2px 6px)`.
* **States:** focus ring 2px `#e6edf3` with 2px offset; text selection `#338ced` with
  `#0b0d10` text; no motion beyond hover and focus.
* **Breakpoints:** under 1100px the draft block stacks; under 640px pick rows show 3 per row;
  under 480px tables tighten their padding.

Tailwind CSS 4 setup:

```css
@import "tailwindcss";

@theme {
  --color-ground: #0e1116;
  --color-surface: #161b22;
  --color-raised: #1c222b;
  --color-inset: #12161c;
  --color-line: #2a313c;
  --color-field-border: #3a4250;
  --color-ink: #e6edf3;
  --color-muted: #9aa4b2;
  --color-faint: #8b95a3;
  --color-team-1: #338ced;
  --color-team-2: #e76624;
  --color-on-team: #0b0d10;
  --font-sans: var(--font-inter), system-ui, -apple-system, "Segoe UI", sans-serif;
  --radius-ui: 4px;
}
```

## 8. Components

| Component | Shows | Client or server |
|---|---|---|
| `TopBar`, `Footer` | Wordmark, navigation, data freshness, disclaimer | Server |
| `MatchHeader` | Title, match line, SLMN.GG link | Server |
| `MatchControls` | Team selects, swap, format toggle | Client |
| `WinChanceCard` | Series numbers, split bar, sentence, underdog line | Client (updates with the draft) |
| `ReplayStrip` | The 20 cells, grouped in fives | Client |
| `MapChanceTile`, `ReasonsTile`, `BasisTile` | The three detail tiles | Client |
| `DraftBoard` | Team rows, bans, on-the-clock panel, map switcher, undo and reset | Client |
| `SwingChart`, `StepStrip`, `DraftTable` | Chart, strip and table twin | Client |
| `Suggestions` | Best picks for both teams | Client |
| `HeroPool`, `HeroDetail` | Search, role filter, hero buttons, detail | Client |
| `TeamComparison`, `FormChips`, `HeadToHead` | The comparison table and meetings | Server |
| `ComfortHeroes`, `Roster`, `RankBadge` | Most picked heroes, players and ranks | Server |
| `TrackRecord`, `AccuracyRange`, `CalibrationChart` | The model panel | Server |

Charts are plain SVG drawn from data (no chart library needed), each with `role="img"`, an
`aria-label` that states the takeaway, and a table twin.

## 9. Rules for numbers and words

* **Whole percentages only.** Never decimals on a win chance, never 0% or 100% (show 1% to 99%).
* **Series from map chance**, assuming independent maps: first to n = (best of + 1) / 2,
  P = sum over k from 0 to n-1 of C(n-1+k, k) p^n (1-p)^k. Bo3: p^2 (3 - 2p). At p = 0.61 a Bo3
  is 0.66 and a Bo5 0.70. Say on the About page that maps are treated as independent.
  **While a map is drafted** (as built): that map uses its own chance p1, which includes the
  draft; maps not drafted yet use the chance before the draft p0. A Bo3 at 0 to 0 is then
  p1 (1 - (1 - p0)^2) + (1 - p1) p0^2: with the design's 61% and 58% that is 64%, not the 66% of
  using 61% for every map. The series score counts in the real format; another format is a
  what-if from 0 to 0.
* **Frequency words:** describe the favourite's chance with the nearest simple fraction
  (1 in 2, 3 in 5, 2 in 3, 3 in 4, 4 in 5, 9 in 10, and 19 in 20 above 92%; a tie goes to the
  fraction nearer even), and always state the underdog's chance too.
* **Confidence words**, always beside the number: 50 to 55% coin flip, 56 to 65% slight
  edge, 66 to 80% favoured, above 80% strong favourite.
* **20-cell strip:** round(p x 20) cells for team 1.
* **Small samples:** always show the number of maps; a hero or team rate needs at least 5
  maps before it is highlighted or ranked (our own threshold).
* **Scope labels:** "DLNS only" for tournament numbers, "Ranked games, Phantom and up
  (Deadlock API)" for global ones.
* **Explain derived numbers** in one sentence where they appear (the rating, the Brier score).
* **No betting words:** no "odds", "bet" or currency signs; say "win chance".
* **Team 1 on the left or top, team 2 on the right or below**, everywhere. Team colours follow
  open decision 1.

## 10. States

| State | When | What the page shows |
|---|---|---|
| First visit | No match chosen | The next upcoming DLNS match; with none, the two highest-rated teams, and the card says what it can show for them |
| Same team twice | Both selects equal | The team chosen in one select is disabled in the other (as built) |
| Before the draft | No steps done | Team-only prediction; the draft block invites step 1 |
| Draft in progress | Some steps done | As designed |
| Draft complete | All steps done | Final map chance; suggestions hidden |
| Low data | A team has fewer than 5 DLNS maps | A "Low data" badge with the reason and a wider range |
| Too little data | Fewer than 3 maps | "Not enough data to call" instead of a number |
| Model offline | `/api/predict` returns 503 | Teams and stats still show; the card explains and offers a retry. As built, the reason decides the message: service down (retry), a draft the export does not cover (undo or reset), or two teams the export has never seen (needs the live model) |
| Loading | Waiting for a prediction | The previous numbers stay at reduced opacity; no skeleton flash |
| Format change | Bo1, Bo3, Bo5 | The series chance recalculates at once |

## 11. Accessibility (WCAG 2.2 AA)

* Every control is a real `<button>`, `<a>`, `<select>` or `<input>` with a label, reachable
  by keyboard, with the visible focus ring; targets at least 44px.
* Colour never works alone: team names or codes everywhere, the team 2 hatch, W and L letters,
  "Ban" on banned heroes.
* Text contrast at least 4.5:1 (section 7 lists the measured values).
* Charts have a text summary and a table twin; the draft order is a list with labels per step.
* `aria-live="polite"` on the win chance when the draft changes.
* Respect `prefers-reduced-motion` if any motion is added later.
* Playwright runs axe on every page, at desktop width, at 390px and at 320px; zero violations is part of done.
* Focus never falls back to the page when a control disappears (after a pick, after retry, undo or
  reset), and a sticky panel never hides the focused element (WCAG 2.4.11).

## 12. Performance and security

* Hero portraits through `next/image` with `remotePatterns` for
  `assets-bucket.deadlock-api.com`. Do not commit hero art to the repo.
* Cache Deadlock API responses on the server (revalidate once a day); never call it from
  the browser. Be polite with request volume.
* Generate as much as possible at build time from `data/dlns.json`; only predictions are live.
* Security headers like JIJ's: a Content Security Policy that allows images from our own
  domain and `assets-bucket.deadlock-api.com`, and connections only to our own domain (the
  browser talks to our route handlers, never to `MODEL_URL` directly).
* `MODEL_URL` is a server-side environment variable; no keys in client code.
* `/api/predict` refuses bodies over 16 KB and drafts over 18 steps before doing any work, and the
  image optimiser only accepts hero and rank images from the Deadlock API bucket, without a query
  string (as built).

## 13. Legal and naming

* Footer on every page: "Fan project for the DLNS hackathon. Not affiliated with Valve or
  SLMN.GG. Deadlock is a trademark of Valve Corporation. Hero art and rank badges by Valve,
  via the Deadlock API (deadlock-api.com, not endorsed by Valve). Match history: DLNS on
  SLMN.GG (dlns.slmn.gg). Win chances are statistical estimates, not betting advice."
* The About page carries the full disclaimer, the method (data, model, test split, the 64%
  baseline) and the sources.
* No Valve or DLNS logos, no Valve fonts, no SLMN.GG Industry font.
* The name "DLNS Predictor" is a working name until the DLNS organizers agree.

## 14. Tests and definition of done

**Vitest**
* Series chance: Bo3 at 0.61 gives 0.66; Bo1 returns p; Bo5 at 0.61 gives 0.70.
* Frequency words, confidence words, 20-cell rounding, the 1% to 99% clamp.
* Draft order builder for 16 and 18 steps from `pick_ban_order`.
* zod schemas reject a broken dataset and a broken model answer.

**Playwright**
* Choose two teams and see a prediction; change the format and see the series chance change.
* Simulate a draft: clicking heroes fills the steps, the chance and chart update, undo works.
* Hero search and role filter.
* Model offline (mocked 503) shows the message and keeps the stats.
* At 390px wide: no horizontal page scroll, everything reachable.
* axe: no violations on Predict, Track record and About.

**Done when** the three must pages work with real data, every test passes, the site is on a
public URL, and the result has been checked against the screenshots.
Then run Impeccable's finish steps: `impeccable detect` on the changed files, the
`impeccable-finish-reviewer` agent, and the `impeccable-documenter` agent, which writes
`DESIGN.md` from the built site.

## 15. Milestones (a proposal; the team decides)

| Dates | Person B builds | Needs from |
|---|---|---|
| 16 to 18 Dec | `web/` scaffold, tokens, all components with the sample data from the design (**done 16 Dec**, see [web/README.md](../web/README.md)) | Nobody |
| 19 to 22 Dec | `import-data.ts` and the real teams, matches, drafts and rosters; Deadlock API heroes and ranks | Person A: the clean dataset and its data dictionary |
| 23 to 27 Dec | `/api/predict` and `/api/track-record` against the model service or the JSON fallback; the draft simulator | Person C: the model contract in section 5 |
| 28 to 30 Dec | States, phone and accessibility polish, tests, Impeccable review, Track record and About pages | Everyone: a test round on real phones |
| 31 Dec | Deploy, final check, submit | |

Christmas sits inside this plan, so agree who is available when.

## 16. Open decisions

1. **Team colours.** The design uses team 1 blue and team 2 orange. In the game, team 1 (The
   Hidden King) is amber. If the data records which side each team played, colour by side;
   otherwise keep one convention. Swapping is one token change.
2. **The exact 3-ban order** in DLNS (from `pick_ban_order` in the data).
3. **Model output:** can it give a likely range, score a partial draft step by step and
   suggest heroes? Every one of these has a fallback above.
4. **Live draft feed:** does SLMN.GG update picks and bans during the broadcast? If yes, the
   page can follow a live draft with the countdown; if not, the draft simulator is the way in.
5. **Model hosting:** a live service (for any draft) or the JSON fallback (for known matches).
6. **The name** "DLNS Predictor": ask the organizers.
7. **What "team 1" means** in the DLNS records: needed to explain the 64% baseline.

## 17. Design direction (Impeccable)

The direction is recorded for Impeccable in `design/impeccable/surfaces/web-app-page-tsx.md`, so
Claude Code sessions that build `web/app/page.tsx` with the Impeccable skill pick it up.
In short: the category standard, a clean dark scoreboard, played straight at full craft, with
the Live Desk draft block from Option C. It refuses an "odds" banner with decimals; the one
idea is "who is favoured, by how much, and how the draft is moving it, said plainly and checked
against the track record". It is built code-first; there is no image comp.

## Sources

* Research and its sources: [research.md](research.md)
* Deadlock API: [OpenAPI spec](https://api.deadlock-api.com/openapi.json), [deadlock-api.com](https://deadlock-api.com/)
* DLNS data: [dlns.slmn.gg](https://dlns.slmn.gg/)
* Accessibility: [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
* Design skills used: [Impeccable](https://github.com/pbakaus/impeccable) and the others in
  [skills-used.md](skills-used.md)

---

Written with the assistance of Claude Opus 5.5 (Anthropic, 2026).
