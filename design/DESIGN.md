---
name: DLNS Predictor
description: Win chances for Deadlock Night Shift matches, on a clean dark scoreboard.
colors:
  ground: "#0e1116"
  surface: "#161b22"
  raised: "#1c222b"
  raised-selected: "#262d38"
  inset: "#12161c"
  line: "#2a313c"
  field-border: "#3a4250"
  ink: "#e6edf3"
  muted: "#9aa4b2"
  faint: "#8b95a3"
  team-1: "#338ced"
  team-2: "#e76624"
  on-team: "#0b0d10"
typography:
  display:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(40px, 7vw, 56px)"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  headline:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.25
    fontFeature: "tnum"
  title:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  inner: "2px"
  base: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  page-inline: "clamp(16px, 3vw, 32px)"
  section-inline: "clamp(16px, 2.5vw, 32px)"
  section-inline-sm: "clamp(16px, 2.5vw, 24px)"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.base}"
    padding: "0 16px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.line}"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.field-border}"
  toggle:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "0 14px"
    height: "44px"
  toggle-hover:
    backgroundColor: "{colors.raised-selected}"
  toggle-pressed:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
  input:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "0 12px"
    height: "44px"
  tag:
    backgroundColor: "{colors.line}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    padding: "2px 8px"
  section:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.base}"
    padding: "24px {spacing.section-inline}"
  tile:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.base}"
    padding: "16px"
  slot-empty:
    backgroundColor: "{colors.inset}"
    textColor: "{colors.faint}"
    rounded: "{rounded.base}"
  team-badge-1:
    backgroundColor: "{colors.team-1}"
    textColor: "{colors.on-team}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    size: "44px"
  team-badge-2:
    backgroundColor: "{colors.team-2}"
    textColor: "{colors.on-team}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    padding: "3px"
    size: "44px"
  team-code:
    backgroundColor: "{colors.line}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    padding: "0 4px"
    height: "44px"
  form-chip-won:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    size: "22px"
  form-chip-lost:
    backgroundColor: "{colors.line}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    size: "22px"
  season-stop:
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    padding: "10px 4px 8px"
    width: "60px"
  season-stop-hover:
    backgroundColor: "{colors.raised}"
  sort-header:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    padding: "0 8px"
    height: "44px"
  sort-header-active:
    textColor: "{colors.ink}"
  nav-link:
    textColor: "{colors.muted}"
    padding: "0 12px"
    height: "44px"
  nav-link-current:
    textColor: "{colors.ink}"
---

> **History, not instructions.** This page describes the first design, which Claude proposed and Quinten chose in
> December 2026, with sample data. The site has changed since then, and the hackathon doesn't allow AI for design. What
> counts now: [../CLAUDE.md](../CLAUDE.md), [who-made-what.md](who-made-what.md) and [../web/README.md](../web/README.md).

# Design System: DLNS Predictor

## Overview

**Creative North Star: "The Clean Dark Scoreboard"**

The category standard for esports match data, played straight: a dark ground, flat panels stacked in a few tone steps, two team colours, and big whole-number percentages. The scoreboard reads at a glance next to a live stream on a phone, and every number sits beside the words and evidence that qualify it. Nothing in the visual layer adds hype; the system's confidence comes from restraint, legibility and order, not from effects.

Density is working-screen density: sections of 24px vertical padding, tiles of 16px, 44px controls throughout. Depth is tonal, not shadowed: ground, section, tile and selected tile are successive lightness steps, and empty slots sink one step below the section. Motion is limited to hover and focus state changes; nothing animates on its own.

Team identity is the one place colour carries weight, and even there it never carries it alone: team 1 is blue and solid, team 2 is orange and always hatched, and both always appear with a name or code and a fixed side (team 1 left, team 2 right).

**Key Characteristics:**
- Dark, flat, tonal layering in five steps from inset to raised-selected.
- Two team hues, team 2 always hatched; ink-white for every non-team accent.
- Inter at exactly five sizes, tabular figures for every number.
- One 4px radius on every surface and control.
- 44px minimum targets; a 2px ink focus ring with 2px offset everywhere.
- No motion beyond hover and focus.

## Colors

A near-neutral cool-grey dark palette carrying two saturated team colours and nothing else.

### Primary
- **Team 1 Signal Blue** (team-1): fills team 1 badges, split-bar halves, replay-strip cells, swatches and the bottom bar under a team 1 pick. Also the text-selection colour.

### Secondary
- **Team 2 Ember Orange** (team-2): the same roles for team 2, always drawn with the diagonal hatch so the side reads without colour vision.
- **On-Team Black** (on-team): text set on either team colour (5.7:1 on blue, 5.9:1 on orange), and the hatch stroke.

### Neutral
- **Ground** (ground): page background, form field fill, and the "current slot" fill inside a section.
- **Surface** (surface): every top-level section, the top bar and the footer.
- **Raised** (raised): tiles inside a section, toggles, hero tiles, the on-the-clock panel.
- **Raised Selected** (raised-selected): hover and selected state of raised elements.
- **Inset** (inset): empty draft slots; the one step below surface.
- **Line** (line): table rules, tag and data-label fills, secondary button fill, empty bar tracks, the team code badge, the lost form chip.
- **Field Border** (field-border): the 1px stroke on inputs and selects, secondary button hover, scrollbar thumb, the 2px line joining the season line's stops.
- **Ink** (ink): primary text, primary button fill, pressed toggle fill, focus ring, current-step outline, the range bracket on the map bar.
- **Muted** (muted): secondary text, labels, inactive nav links (6.9:1 on surface).
- **Faint** (faint): placeholders and empty-slot labels only (5.7:1 on surface).

### Named Rules
**The Two Teams Rule.** Blue and orange belong to team 1 and team 2 and to nothing else. Any accent that is not a team is ink.

**The Hatch Rule.** Every team 2 fill carries the 45-degree hatch (2px on-team stroke at 50%, 6px repeat). It is the colour-independent team 2 mark, not decoration. Where text sits on a team 2 fill, the hatch frames a solid centre so the text stays readable.

**The Never By Colour Alone Rule.** A team colour is always paired with the team's name or code and its fixed side.

**The Team On Its Own Rule.** A team shown on its own, outside a match (its team page, the teams table), is drawn in ink: its code sits on a line-filled badge (TeamCode), never on blue or orange. Team colours appear only once a team is team 1 or team 2 of a match (TeamBadge, TeamSwatch, split bars). This follows from the Two Teams Rule.

## Typography

**Display Font:** Inter (self-hosted via next/font, with system-ui, -apple-system, Segoe UI fallback)
**Body Font:** Inter
**Label/Mono Font:** Inter (no second family)

**Character:** One neutral grotesque doing everything, with hierarchy carried by size and weight steps rather than a second voice. Numbers are tabular so percentages hold still as they change.

### Hierarchy
- **Display** (700, clamp(40px, 7vw, 56px), 1): the series win chances only.
- **Headline** (700, 28px, 1.25): page titles (match header, secondary page intros) and secondary numbers (map win chance, current draft step).
- **Title** (600, 18px, 1.5): section headings, team names, the plain-language headline sentence, the wordmark (700).
- **Body** (400, 15px, 1.5): running text; tile headings use body size at 600.
- **Label** (400, 13px, 1.5): field labels, captions, table headers (500), tags and badges (600 to 700), footer.

### Named Rules
**The Five Sizes Rule.** 13, 15, 18, 28 and the 40 to 56px series clamp. No other text size.

**The Whole Numbers Rule.** Every number is set with tabular figures; percentages are whole numbers at display or headline size.

**The Calm Wrap Rule.** Body copy and list items use pretty wrapping (no one-word last lines); headings use balanced wrapping.

**The Honest Rate Rule.** A DLNS rate is shown as a whole percentage only from 5 maps; below that the count stands alone ("3 maps, won 2"). A rate that is not zero never reads "0%": one map in 223 is "<1%". Every rate sits beside the count it comes from (ratePercent).

**The Shared Rank Rule.** A team's rank is its rating's place within its own division, never across divisions. Equal ratings share a rank (1, 2, 2, 4), and a team without a decided map has no rank: the rank is left out, not shown as last.

## Layout

Content sits in a centred column of max 1280px with fluid page padding (page-inline). The page is a vertical stack of surface sections with a 24px gap; each section has 24px (sometimes 20px for the compact match header) vertical padding and fluid inline padding (section-inline, or section-inline-sm for denser sections). Inside sections, spacing steps are 8, 12, 16 and 20px; tiles use 16px padding.

Tile groups use auto-fit grids with a 260px minimum, so three tiles become one column on phones without breakpoints. The hero pool is an auto-fill grid of 84px minimum tiles. The draft board stacks below 1100px (board breakpoint) and runs team 1 | on-the-clock panel (176px) | team 2 above it. The top bar puts the navigation on its own sideways-scrolling row below 1024px. Data tables tighten cell padding from 8px to 4px below 480px.

Below 640px (sm) the match header becomes a scoreboard: one row per team, badge and name on the left and its maps won at 28px on the right, team 1 above team 2; from 640px it runs team 1 | the score | team 2. At the same breakpoint the compact win chance moves its caption from between the two numbers to below the bar, and the team page's most picked row runs six hero cards instead of three. The season line wraps like text rather than scrolling, so every match stays in view.

The layout must hold at a 390px phone width. Touch screens (coarse pointer) get 16px text in inputs and selects so focusing a field never zooms the page.

## Elevation & Depth

Depth is tonal layering, not shadow: ground, inset, surface, raised and raised-selected are lightness steps of the same cool grey, and a surface's role is read from its step. Borders are reserved for form fields (field-border, 1px) and table row rules (line); everything else separates by tone.

### Shadow Vocabulary
- **Inset ring** (`box-shadow: inset 0 0 0 2px var(--color-ink)`): the selected hero tile. An inset ring rather than an outline, so the focus outline still shows on top.
- **Current underline** (`box-shadow: inset 0 -2px 0 var(--color-ink)`): the current page in the navigation.
- **Floating detail** (`box-shadow: 0 8px 24px rgb(0 0 0 / 0.45)`): only on the hero detail bar, a raised tile that sticks to the bottom of tall screens (min-height 40rem) inside the hero pool section.

### Named Rules
**The Tone Step Rule.** Separate surfaces by a lightness step, not an outline. A new layer goes one step up (or one step down for something empty).

**The Sticky Lift Rule.** An ambient shadow appears only on an element that floats over scrolling content. Resting surfaces are flat.

## Shapes

Every surface, control, badge, hero icon and swatch uses the one 4px radius. The only inner radius is 2px, on the solid centre inside the hatched team 2 badge. Bars that are split in two (series and map split bars) round only their outer ends; a pick card rounds its top and its team colour bar rounds its bottom so they read as one 4px-cornered piece. Banned heroes are greyed and struck through with a single 2px ink diagonal. Icons are authored SVG with a 2px round-capped stroke.

## Components

### Buttons
Plain, solid, confident; the action is always ink.
- **Shape:** gently squared corners (4px), at least 44px tall.
- **Primary:** ink fill, ground text, 600 weight, 16px inline padding. One per area (Try again, Draft this hero).
- **Secondary:** line fill, ink text; hover steps to field-border. Used for undo and reset.
- **Hover / Focus:** colour change only, no transition; 2px ink focus ring at 2px offset.

### Toggles (segmented filters, Bo1/Bo3/Bo5)
- **Style:** raised fill, ink text, 14px inline padding, 44px tall, grouped with 4px gaps.
- **State:** hover raised-selected; pressed inverts to ink fill with ground text at 700.

### Tags and data labels
- **Style:** line fill, ink text, label size at 600, 4px radius, 2px by 8px padding. Used for "Sample data", "Low data" and the top bar's data label: honest status, never promotion.

### Cards / Containers
- **Corner Style:** 4px.
- **Background:** sections on surface; tiles inside them on raised.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** none.
- **Internal Padding:** sections 24px vertical with fluid inline; tiles 16px.

### Inputs / Fields
- **Style:** ground fill, 1px field-border stroke, 4px radius, 44px tall, 12px inline padding (38px left with an inline search icon). Placeholder in faint.
- **Focus:** the global 2px ink outline at 2px offset.

### Navigation
- **Style:** body size, 12px inline padding, 44px targets. Inactive links muted, hover ink; the current page is ink, 600, with a 2px ink underline drawn as an inset shadow. No underline on nav links; body links are underlined with a 3px offset and turn white on hover.
- **Mobile:** below 1024px the links move to their own row and scroll sideways with a thin scrollbar.

### Team Badge
The team's code on its colour, 44px (or 32px) square, label size at 700 in on-team. Team 2's badge is a hatched 4px square with 3px padding around a solid 2px-radius centre holding the code. Decorative to assistive tech, because the team name is always beside it.

### Team Code
The badge of a team shown on its own, outside a match (see The Team On Its Own Rule): the code in ink, label size at 700, on a line fill, 4px radius, 44px (or 32px) tall with a matching minimum width and 4px inline padding. Used in the team page header and the teams table. Decorative, like the Team Badge. Inside a match, the Team Badge with team colours always takes over.

### Form Chips and Season Line
Form chips are 22px squares (18px below 480px), label size at 700: a win is ink with ground text, a loss is line with ink text, so results never lean on a team colour. "Last 5, newest right" groups them with a 3px gap and one spoken label.
- **Season line:** the team page's matches as one ordered line, oldest first, one stop per finished match. Each stop is a 60px column: the W or L form chip, the opponent's code (600), the score in maps, and the Shift number in muted, all label size with tabular figures.
- **The line:** a 2px field-border rule runs through the chips' centres, starting at the first chip and ending at the last; it is decorative.
- **Links:** each stop is one link to its match page, raised on hover, with a full sentence for screen readers ("Shift 3, Round 2: won 2-1 against Velvet Syndicate"); the visible parts are hidden from assistive tech.

### Draft Fingerprint
The team page's picks and bans, in the draft board's own forms.
- **Most picked:** six hero cards at 280:380 with a 4px radius, the hero name (600) and "11 maps, won 7 (64%)" in muted label size beneath, three to a row on phones, six from 640px.
- **Bans:** rows of 40px struck, greyed hero icons (the banned mark), the hero name (600) and "banned in 9 of 30 maps (30%)" right-aligned in muted label size, separated by line rules. Two lists side by side: what they ban, and what opponents ban against them.

### Sortable Table Header
Each sortable column header is a button filling the th: 44px tall, 8px inline padding, label size, muted at 500 and ink on hover. The active column is ink at 600, carries aria-sort, and shows an authored 12px SVG triangle (up ascending, down descending); inactive columns keep the triangle's space but hide it. A new column starts names A to Z and numbers highest first. Rows without a rate sort last whichever way the column runs, because they are not the lowest rates; ties fall back to the hero name.

### Compact Win Chance
The win chance of an open match on the team and match pages, in a few lines: the two team names in muted label size, each with its Team Swatch on its fixed side, over the series chances at 28px; the 10px split bar; the plain-language headline sentence in 600; the map being drafted in one muted line; and a link to the full prediction on the Predict page. "Chance to win the series, best of 3" sits between the numbers from 640px and below the bar on phones. When either team has fewer than 5 DLNS maps, a Low data tag and one muted sentence lead the block. With no chance to give, it says why in one line and keeps the link.

### Model Verdict
A raised tile in each finished map's section on the match page: the model's chance for each team at 28px, the 10px split bar, and one or two sentences comparing the chance with what happened (mapVerdict). A favourite's chance of 55% or less is called a coin flip, the same word as the Predict page. Shown only for test-set maps, which the model never saw while learning; other maps get one muted line saying why there is no chance. A muted note links to the track record.

### Draft Slots
Pick slots are hero portrait cards (280 by 380 ratio) with a 4px team-colour bar beneath; ban slots are 40px icon squares. Empty slots are inset with a faint label; the slot on the clock is ground with a 2px ink inner outline and the step label in ink.

### Win Chance Split Bar
Two flex halves with a 2px gap, team 1 solid on the left, team 2 hatched on the right, 24px tall for the series and 10px for a map. A likely range is drawn as an open ink bracket above the map bar. Paired with the 20-cell replay strip (five-cell groups, 12px cells, 16px from small screens up).

## Do's and Don'ts

### Do:
- **Do** separate layers by tone step (ground, inset, surface, raised, raised-selected) instead of borders.
- **Do** draw every team 2 fill with the hatch, and pair every team colour with a name or code and a fixed side.
- **Do** keep text to the five sizes (13, 15, 18, 28, clamp(40px, 7vw, 56px)) in Inter, with tabular figures for numbers.
- **Do** use the one 4px radius; 2px only for the solid centre of the team 2 badge.
- **Do** make every control at least 44px tall and keep the 2px ink focus ring with 2px offset.
- **Do** give inputs and selects 16px text on coarse-pointer screens.
- **Do** label sample or thin data with a line-filled tag in plain words.
- **Do** draw a team shown outside a match in ink (TeamCode); keep team colours for team 1 and team 2 of a match.
- **Do** show a DLNS rate as a percentage only from 5 maps, always beside its count, and write "<1%" for a non-zero rate that rounds to 0.
- **Do** rank teams within their division only, with equal ratings sharing a rank and unranked teams left without one.

### Don't:
- **Don't** use blue or orange for anything that is not team 1 or team 2.
- **Don't** draw team 2 as a solid fill where colour is the only cue.
- **Don't** add motion beyond hover and focus state changes.
- **Don't** put shadows on resting surfaces; an ambient shadow is only for an element floating over scrolling content.
- **Don't** add a sixth text size, a second typeface, or a second radius.
- **Don't** colour a win or a loss with a team colour; form chips are ink for a win and line for a loss.
- **Don't** show the model's chance for a map it learned from; the verdict appears only on test-set maps.
