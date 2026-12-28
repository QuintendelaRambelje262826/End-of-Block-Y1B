# Product

> **History, not instructions.** This page describes the first design, which Claude proposed and Quinten chose in
> December 2026, with sample data. The site has changed since then, and the hackathon doesn't allow AI for design. What
> counts now: [../CLAUDE.md](../CLAUDE.md), [who-made-what.md](who-made-what.md) and [../web/README.md](../web/README.md).

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js, the same stack as the team's JIJ Werkplezier project (chosen by Quinten, 15 Dec 2026).
The win prediction model is written in Python by Person C and runs as a separate service
that the site calls, or exports results the site reads. Hosting is undecided.

## Users

Primary: DLNS viewers. Fans of Deadlock Night Shift, the weekly community esports
tournament for Valve's Deadlock, who check which team is favoured before a match and
follow how the live draft (bans and picks) moves the odds.

Also reached, from the project brief: the DLNS hackathon judges, who evaluate the entry,
and the three BUas students and their assessors (Year 1 Block B end of block challenge).

## Product Purpose

Predict which team wins a DLNS match, per map and per series, explain why, and show how
far the prediction can be trusted. The hackathon task is "predict which team wins a match";
the deadline is 1 January 2027. Success for the project: a submitted entry that beats the
64% "team 1 always wins" baseline or gives better calibrated win probabilities. Success for
a viewer: knowing at a glance who is favoured, by how much, and why.

## Positioning

SLMN.GG (dlns.slmn.gg) already shows schedules, brackets and a deep DLNS hero pick and ban
table, but its match and team pages show no form, no head to head, no player ranks and no
prediction. This site fills that gap for DLNS specifically: pre-match and live-draft win
chances built on DLNS match history, with the context behind them and an honest track
record against the 64% baseline. It links to SLMN.GG instead of rebuilding it.

## Operating Context

- DLNS runs weekly "Shifts" with EU and NA divisions (APAC appears in the data too).
  Matches are best of 1 or best of 3; each map (game) has its own draft.
- Draft formats: 2 bans per team (16 steps, the older format) and 3 bans per team
  (18 steps, used in recent Shifts). Each team picks 6 heroes per map.
- Viewers follow matches on the broadcast. Inferred, not confirmed: many will use the site
  on a phone next to the stream, during the draft.
- Hackathon judges review the entry after submission.

## Capabilities and Constraints

- Data: DLNS match history scraped from dlns.slmn.gg with the organizers' permission
  (485 maps from 317 matches, August 2025 to December 2026: teams, hero picks and bans,
  winners, score, format, division, Shift). Deadlock API (deadlock-api.com): 44 heroes with
  portraits and roles, global hero win, pick and ban rates, player ranked badges by Steam id.
- The model gives a win probability per map; a series probability can be derived from it.
- Open: whether the model gives an uncertainty range, whether it can score a partial
  draft step by step, and what "team 1" means in the DLNS records (higher seed, first
  listed or something else). Designs must work if these are missing.
- The draft board must take its step order from the data, not hard-code 16 steps.
- Terminology: Shift (weekly event), map (one game), series or match (best of 1 or 3),
  pick, ban, hero, team 1 and team 2 as listed on SLMN.GG, rank tiers Obscurus to Eternus.

## Brand Commitments

- The name includes "DLNS". Working name: "DLNS Predictor", to be confirmed with the DLNS
  organizers before publishing.
- It must not look like an official SLMN.GG or Valve product. Every page carries: "Fan
  project for the DLNS hackathon. Not affiliated with Valve or SLMN.GG."
- No visual identity is fixed yet.

## Evidence on Hand

- Real: the scraped DLNS records (scraper not in this repo yet), Deadlock API hero art and
  rank badges, the 64% baseline.
- Absent, and not to be invented: model accuracy, calibration and per-step predictions;
  real team logos and colours (SLMN.GG has them, permission to reuse is unconfirmed);
  testimonials or usage numbers. Mockups use labelled sample data with fictional teams.

## Product Principles

1. Say who is favoured and by how much, in plain words and whole numbers. Never present a
   probability as a certainty, and state the underdog's chance just as clearly.
2. Put the evidence next to every prediction: how much data it rests on and how the model
   has done against the 64% baseline.
3. Fill the gaps SLMN.GG leaves and link to it for the rest.
4. Work live during a draft: the current step and the change it caused come first.
5. Honest by default: label sample data, flag small samples, invent nothing.

## Accessibility & Inclusion

WCAG 2.2 AA. Team identity never by colour alone (team 1 blue, team 2 orange, always with
names or codes and fixed positions), text contrast at least 4.5:1, targets at least 24px
(44px preferred), reduced motion respected. Inferred, not confirmed: the interface is in
English for the international EU and NA audience.
