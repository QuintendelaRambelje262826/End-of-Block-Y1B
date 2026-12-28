# Night Shift match predictor

Our entry for the [Night Shift Hackathon](https://hackathon.dlns.gg/): a website that shows which team is
favoured in a Deadlock Night Shift (DLNS) match, by how much and why, and how the draft moves that chance.
Hand it in before 1 January 2027, through the form on the hackathon page. It has to be finished and working by then.

Colin makes the data (`src/`, `data/`), Angel the model (`iterations/`, `service/`), Quinten the website (`web/`).
Everyone works on their own branch. Quinten's is `person-b-quinten-application`.

## The hackathon's rule about AI

> AI-assisted coding (e.g. Claude Code, Codex) is allowed for code only. Any (suspected) use of AI for assets,
> UI, art, etc. will lead to disqualification. AI-assisted coding is allowed, but code quality is taken into
> account when judging, so use it at your own peril.
>
> [hackathon.dlns.gg, Rules, "AI for code only"](https://hackathon.dlns.gg/#rules), read on 28 December 2026

Quinten decided on 28 December 2026 how we read this: the UI may be made with AI, as long as it is code. No pictures
made by AI. The rule itself still names "UI", and we have no written answer of the Night Shift team yet. When there is
one, put it in [design/who-made-what.md](design/who-made-what.md) and follow it.

What that means for Claude in this project:

* Claude writes code, tests, data work and documentation. That includes the UI: layout, colours, sizes and charts, in
  HTML, CSS and TypeScript.
* No photos, images, logos, icons or illustrations made by AI, also not as SVG or CSS. Don't use image tools here.
* Ask Quinten before a big change of the look. Write in `design/who-made-what.md` who proposed it and who chose it.
* Say honestly how something was made. The first design came from Claude, and `design/` shows that. Don't remove or
  reword that history. When something is redesigned by a person, add who did it and when.

## Commands

| What | Command, from the project folder |
|---|---|
| Python packages, tests | `uv sync`, `uv run pytest` |
| Site: install, run | `npx pnpm@12.14.0 --dir web install`, then `... --dir web dev` |
| Site: quick checks | `... --dir web test`, `... --dir web typecheck`, `... --dir web lint` |
| Site: browser tests | `DATASET=sample ... --dir web build`, then `... --dir web test:e2e` |
| New data into the site | `... --dir web import-data` |

`...` stands for `npx pnpm@12.14.0`. A change is done when the checks of the part you touched pass.

## How it fits together

1. `src/` turns Liquipedia and the Deadlock API into `data/`, builds the model (`service/model.json`) and writes
   the files for the site (`data/site/`).
2. `import-data` checks those files and copies them to `web/data/`, together with the statistics it works out.
3. The site calculates every chance itself with `web/lib/win-model.ts`. Angel's service (`service/`) does the same in
   Python, for others. The site doesn't ask it anything.

The steps before every Night Shift are in [service/README.md](service/README.md).

## Good to know

* `web/lib/win-model.ts` and `service/win_model.py` are the same model twice. Change both, then run
  `uv run python tests/test_model_contract.py` to write the shared list of answers again. Both test suites check it.
* The files in `web/data/` are made by scripts. Don't edit them by hand.
* `DATASET=sample` shows made-up teams. Only the browser tests use it.
* The site shows a chance for an old match only when the model had not seen that match before (`inTestSet`).
* Liquipedia's data is CC BY-SA 3.0, so the credit in the footer has to stay.
* Hero portraits and rank badges are Valve's. The site loads them from the Deadlock API. Don't put them in Git.
* Steam ids stay out of `web/`. They are in `data/`, because the data part links players with them.
* Private games stay out of Git: teams see their scrim results as private.
* The site is a fan project: no Valve or Night Shift logos, and no words from betting such as "odds".
* Texts on the site and in the READMEs are in plain, short English, without dashes between sentences.
