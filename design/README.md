# Design: DLNS Predictor website (Person B)

How the look of the website came about, and what a person still has to decide.

**Start with [who-made-what.md](who-made-what.md).** The hackathon allows AI for code only, and the first design was
proposed by Claude. That page says what was made by whom, and has the list of design choices to fill in. Everything
below is the history of that first design, from 15 to 18 December 2026.

![The chosen design at desktop width](chosen/screens/desktop-1440.webp)

## The first design

| File | What it is |
|---|---|
| [build-brief.md](build-brief.md) | The spec the site was built from: pages, data contract with Person A and C, tokens, components, states, tests, milestones |
| [chosen/](chosen/) | The chosen design: [desktop](chosen/screens/desktop-1440.webp) and [phone](chosen/screens/phone-390.webp) screenshots and a [standalone preview](chosen/preview.html) |
| [options.md](options.md) | The four options (basic, bold, attention-grabbing, my pick), how they were made and the choice |
| [research.md](research.md) | What to show and why, with sources |
| [content-spec.md](content-spec.md) | The sample content every option showed |
| [PRODUCT.md](PRODUCT.md) | The product brief the design skills read |
| [DESIGN.md](DESIGN.md) | The design system as built on 18 December |
| [skills-used.md](skills-used.md) | The design skills Claude used, no longer in the project |

To see the chosen design properly, download or clone the repo and open `chosen/preview.html` in
a browser (GitHub only shows its code). It needs an internet connection for the hero art and
the font. All four options sit side by side on a Claude design canvas, private to Quinten
(who can share it): <https://claude.ai/artifact/2qYJmJ6T7pkqBW8JqqzdpP>.

**Everything in the design is sample data:** the teams, players, results and win chances
are made up. Only the hero names, hero art and rank names are real.

## Folder map

```
design/
  README.md             this file
  who-made-what.md      who made which part, and the choices for a person
  build-brief.md        the build spec for the Next.js site
  options.md            the four options and the choice
  research.md           research with sources
  content-spec.md       the sample content
  PRODUCT.md, DESIGN.md the product brief and the design system
  skills-used.md        the design skills that were used
  impeccable/           notes of the Impeccable skill for each page
  chosen/
    preview.html        the chosen design as one static page
    screens/            desktop (1440 wide) and phone (390 wide) screenshots
  canvas-source/
    src/                design canvas sources: Main (option A), OptionB, OptionC, OptionD, Chosen
    build.py            checks a source and writes the canvas version to out/
    flatten.py          turns a source into a static page, for example the preview
    asset_map.json      image tokens to the canvas's uploaded images
    cdn_map.json        image tokens to the Deadlock API's public image host
```

The `.dc.html` files only render on the design canvas. To regenerate the preview after
editing `canvas-source/src/Chosen.dc.html`:

```bash
python3 design/canvas-source/flatten.py Chosen design/chosen/preview.html
```

## Rules we keep

* No hero art is committed as separate files: the preview and the site load it from the Deadlock API. It is only visible
  in the two screenshots.
* No betting words, no Valve or DLNS logos, and the disclaimer on every page.
* Fan project for the DLNS hackathon, not affiliated with Valve, Deadlock Night Shift or Liquipedia.

---

Design made with the assistance of Claude Opus 5.5 (Anthropic, 2026), using the design skills in
[skills-used.md](skills-used.md) (Impeccable, design-taste-frontend, dataviz and others). This page was updated with
the assistance of Claude Opus 5.6 (Anthropic, 2026).
