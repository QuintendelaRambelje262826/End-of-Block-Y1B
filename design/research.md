# Front-end research for the DLNS Predictor

What the website should show, how to show a win chance so people read it correctly, and
which visual world fits. Done on 15 December 2026. Every claim links to its source; claims
marked "unverified" rest on search results because the page itself could not be opened.

## 1. What already exists, and the gap we fill

| Site | What it already shows | What it lacks |
|---|---|---|
| [dlns.slmn.gg](https://dlns.slmn.gg/) (the official DLNS site) | Schedule, brackets, a deep hero pick and ban table ([/stats](https://dlns.slmn.gg/stats)), per-map picks and bans behind a spoiler toggle | No form, no head to head, no player ranks and no prediction on match and team pages |
| [DeadFrag](https://www.deadfrag.com/teams/cloud9) | DLNS team records, a last 5 W/L strip, top heroes, player stats | No draft display, mixes DLNS with other events |
| [Statlocker draft](https://statlocker.gg/draft) | The best Deadlock draft board found: 18-step timeline, 6 pick and 3 ban slots per side, 44-hero grid | No win chance during the draft, no search or role filter |
| [deadlock-api.com Team Builder](https://deadlock-api.com/analytics/team-builder) | The clearest Deadlock win-chance layout ("56% : 44%", factor rows) | Uses public ranked games, not pro matches |

So the Predict page focuses on what nobody shows for DLNS: form, head to head, ranks, a
live win chance during the draft, and the model's honest track record.

**Draft format:** recent DLNS maps use 3 bans per team (18 steps); older ones use 2 bans
(16 steps). SLMN.GG's hero stats filter lists "2 bans (260)" and "3 bans (49)", and the
Shift #68 Finals shows 3 bans per side ([dlns.slmn.gg/stats](https://dlns.slmn.gg/stats),
[Statlocker](https://statlocker.gg/draft)). The exact DLNS 3-ban order still has to be
confirmed from the data.

## 2. Showing a win chance so people read it correctly

| Finding | What we do with it | Source |
|---|---|---|
| People reason better with natural frequencies than with percentages | Every headline chance also says "about 2 times in 3" | Gigerenzer and Hoffrage 1995, [doi:10.1037/0033-295X.102.4.684](https://doi.org/10.1037/0033-295X.102.4.684) |
| A strip of 20 discrete outcomes beat smooth charts and 100-dot displays for reading uncertainty | A 20-cell "if this series were played 20 times" strip next to the number | Kay, Kola, Hullman and Munson 2016, CHI, [doi:10.1145/2858036.2858558](https://doi.org/10.1145/2858036.2858558) |
| Show both outcomes, use a fixed denominator, pair words with numbers | Both teams' chances always shown; confidence words always next to a number | Spiegelhalter, Pearson and Short 2011, Science, [doi:10.1126/science.1191181](https://doi.org/10.1126/science.1191181) |
| Decimals on a win chance are false precision; 60% is close to a coin flip | Whole percentages only; 56 to 65% is called "slight edge" | Gelman, Hullman, Wlezien and Morris 2020, [JDM paper](https://mucollective.northwestern.edu/files/2020%20-%20Gelman,%20Information,%20Incentives%20and%20Goals%20in%20election%20forecasts.pdf) |
| Probability forecasts make outcomes feel more certain than they are | The underdog's chance gets its own sentence, as readable as the headline | Westwood, Messing and Lelkes 2020, Journal of Politics, [doi:10.1086/708682](https://doi.org/10.1086/708682) |
| Showing numeric uncertainty barely lowers trust | Show a likely range when the model has one | van der Bles et al. 2020, PNAS, [doi:10.1073/pnas.1913678117](https://doi.org/10.1073/pnas.1913678117) |
| Hard-edged uncertainty shapes get misread | Ranges drawn as a soft band, never a box | Padilla et al. 2018, [doi:10.1186/s41235-018-0120-9](https://doi.org/10.1186/s41235-018-0120-9) |
| Riot's esports win-probability graph puts a 50% centre line with each team on its own half | The draft chart uses the same layout, with draft steps instead of game time | [LoL Esports dev diary](https://lolesports.com/en-US/news/dev-diary-win-probability-powered-by-aws-at-worlds) |
| A surprising post-draft number needs its reasons beside it | "Why Brass Lanterns lead": the top factors in points | [OpenAI Five benchmark](https://openai.com/index/openai-five-benchmark-results/) |
| Small samples cannot prove calibration (10 maps at 70%: 5 to 9 wins is normal) | Few calibration bins, map counts and ranges shown | Gelman et al. 2020 (above) |

Confidence words used on the site: 50 to 55% coin flip, 56 to 65% slight edge, 66 to 80%
favoured, above 80% strong favourite (our own bands, built on the sources above).

## 3. Accessibility

| Rule | What we do | Source |
|---|---|---|
| Colour is never the only cue (WCAG 2.2, 1.4.1) | Team names or codes everywhere, team 2 carries a diagonal hatch, W and L are letters | [W3C 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) |
| Text contrast at least 4.5:1 (1.4.3) | All text measured: 14.6:1, 6.9:1 and 5.7:1 on the main surface | [W3C 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |
| Chart marks at least 3:1 (1.4.11) | Team colours checked with the dataviz palette validator | [W3C 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) |
| Blue against orange works for colour-blind viewers; red against green does not | Team 1 blue, team 2 orange | [Claus Wilke, Fundamentals of Data Visualization](https://clauswilke.com/dataviz/color-pitfalls.html) |

## 4. Visual identity

* Deadlock is set in an occult, early 20th century New York ("the Cursed Apple"), and the
  press describes it as "art deco architecture filtered through a haunted lens"
  ([playdeadlock.com](https://www.playdeadlock.com/cityneversleeps),
  [games.gg](https://games.gg/news/deadlock-city-never-sleeps-update-peak/),
  [PC Gamer](https://www.pcgamer.com/games/moba/deadlocks-occult-new-york-setting-already-has-such-excellent-vibes-that-i-might-become-a-moba-guy-just-to-see-where-valve-takes-it/)).
* The game's two sides are The Hidden King (amber, team 1 in the game files) and The
  Archmother (sapphire). "Amber Hand" and "Sapphire Flame" are older names
  ([game text file](https://raw.githubusercontent.com/SteamDatabase/GameTracking-Deadlock/master/game/citadel/resource/localization/citadel_main/citadel_main_english.txt)).
* DLNS's own look is deep teal with gold-foil art deco frames and an arched badge
  ([dlns.slmn.gg/theme](https://dlns.slmn.gg/theme)). We avoid it so the site cannot be
  mistaken for an official DLNS product.
* Valve has no fan-site policy; its trademark notices and deadlock-api.com's own wording
  point to a clear disclaimer, no Valve logos and hero art loaded from the API rather than
  shipped as a pack ([deadlock-api.com](https://deadlock-api.com/)).
* No betting words ("odds", "bet"): it is off-brand for a student entry and invites the
  wrong reading.

## 5. Open questions for the team

1. **Team colours.** The mockups use team 1 blue. In the game, team 1 is amber. If Person
   A's data records which in-game side each team played, colour by side; otherwise agree
   one convention.
2. **3-ban order.** Confirm the exact DLNS 18-step order from the scraped data.
3. **Model output.** Can Person C's model give a likely range, and can it score a partial
   draft step by step? The page has fallbacks if not (see the build brief).
4. **Name.** Check "DLNS Predictor" with the DLNS organizers.
5. **"Team 1".** What does team 1 mean in the DLNS records (higher seed, first listed)? It
   explains the 64% baseline.

---

Research gathered with the assistance of Claude Opus 5.5 (Anthropic, 2026), using web
research agents and the design skills in [skills-used.md](skills-used.md).
