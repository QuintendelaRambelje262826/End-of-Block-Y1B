# The four design options and the choice

> **History, not instructions.** This page describes the first design, which Claude proposed and Quinten chose in
> December 2026, with sample data. The site has changed since then, and the hackathon has a rule about AI. What
> counts now: [../CLAUDE.md](../CLAUDE.md), [who-made-what.md](who-made-what.md) and [../web/README.md](../web/README.md).

All four options show exactly the same content ([content-spec.md](content-spec.md), sample
data with fictional teams), so they differ only in look, layout, density and one signature
idea. They live side by side on a Claude design canvas (private to Quinten, who can share
it): <https://claude.ai/artifact/2qYJmJ6T7pkqBW8JqqzdpP>. The sources are in
the [Git history](https://github.com/QuintendelaRambelje262826/End-of-Block-Y1B/tree/ba128d4/design/canvas-source/src).

## How they were made

1. Front-end research ([research.md](research.md)) fixed the content and the rules for showing
   a win chance.
2. The [Impeccable](https://github.com/pbakaus/impeccable) design skill set up the product
   brief ([PRODUCT.md](PRODUCT.md)) after three questions: main user (DLNS viewers),
   stack (Next.js) and name (with "DLNS").
3. Impeccable's direction roll (seed `459ac16c867afea9`, operate mode, because the page is a
   working screen) picked candidate 5 from our own list of seven visual worlds, ordered by
   how strongly DLNS fans would recognise them:
   1. Deadlock's own 1930s art deco and occult world
   2. The stream's draft broadcast overlay
   3. A 1920s boxing "tale of the tape" card
   4. A tarot or oracle reading
   5. **New York subway wayfinding** (the roll's pick)
   6. A 1920s racing form guide
   7. A weather forecast "chance of rain" graphic
4. Six outside "challenger" worlds were judged against it and all declined (a pastel mascot
   catalogue, an airline timetable, a bitmap type specimen, a Crouwel grid, an acetate manual,
   a black and white data field); each still lent the subway direction one discipline.
5. The four options map to what Quinten asked for: basic, bold, attention-grabbing, and my pick.

## The options

| Option | Idea | Case for it | Honest risk |
|---|---|---|---|
| **A. Basic, "Clean scoreboard"** | The familiar dark esports stats page, played straight | Easiest to read and to build | Looks like other stats sites |
| B. Bold, "Draft Line" | The draft drawn as a subway line, each step a station | Most original idea, strong demo moment | White page is bright on a dark stream night; the subway map is a known trope |
| C. Attention, "Live Desk" | Stream broadcast energy: win chance as two big colour fields, countdown ring | Grabs attention, suits use next to the stream | Motion can distract; hardest to build |
| D. My pick, "Amber and Sapphire" | Deadlock's own world: warm black, amber against sapphire, arched draft windows | Feels like Deadlock, calm enough for data | The most familiar look for this audience |

## The choice (16 December 2026)

Quinten chose **Option A with one change: the "Map 1 draft" information from Option C**,
rebuilt in A's look:

* each team gets one row of 6 picks with its bans underneath
* an "On the clock" panel with a countdown ring sits between the teams
* the win-chance chart has a strip of hero icons under it, one per draft step
* the suggested picks for both teams sit inside the draft block

Because C's chart needs about 1000px of width, the draft block spans the full page under the
prediction, and "How sure is the model?" moved under the hero pool. C's motion (the newest
line segment drawing in) was left out, because A has no animation.

Result: [preview and screenshots](https://github.com/QuintendelaRambelje262826/End-of-Block-Y1B/tree/ba128d4/design/chosen) (in the Git history) and the
[build brief](build-brief.md) for the Next.js site.

---

Written with the assistance of Claude Opus 5.5 (Anthropic, 2026).
