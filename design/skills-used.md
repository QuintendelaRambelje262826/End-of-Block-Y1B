# Design skills that were used, and why they are gone

From 15 to 18 December 2026 Claude Code used these design skills for the site: for the four design options, the
design system ([DESIGN.md](DESIGN.md)) and Impeccable's reviews of the built pages. On 28 December we read the
hackathon's rule that AI may only be used for code ([who-made-what.md](who-made-what.md)). Since then this project
doesn't use them, and they are no longer in `.claude/` on this branch. They are still in the Git history (up to
commit `157f37f`) and in the JIJ project. The rest of this page is as it was on 15 December.

---

## Where they came from

These were the same design skills as in the JIJ Werkplezier project
(`QuintendelaRambelje262826/JIJ-Werkplezier-Web`, branch
`claude/agitated-antonelli-369d04`, commit `4d23918`, copied on 15 December 2026).
The files were byte-for-byte copies; nothing was edited.

| Skill | What it is for | Original source |
|---|---|---|
| `impeccable` (v4.7.0, tool 0.1.16) | Full design suite: shape, critique, audit, polish, bolder, quieter, colorize, typeset, layout, animate, delight, overdrive and more | [pbakaus/impeccable](https://github.com/pbakaus/impeccable), docs at [impeccable.style](https://impeccable.style/docs/), Apache 2.0 |
| `design-taste-frontend` | Art direction from a study of 247 curated sites; draws distinct directions and checks its own render | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) (`skills/taste-skill`) |
| `web-design-guidelines` | Reviews UI against the Web Interface Guidelines | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) |
| `emil-design-eng` | Emil Kowalski's approach to UI polish and component design | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| `apple-design` | Apple's interface and motion principles, for the web | emilkowalski/skills |
| `break-ui` | Stress-tests UI with worst-case data (long names, zero items, huge numbers) | emilkowalski/skills |
| `prototype` | Builds several different versions of a UI piece behind a picker | emilkowalski/skills |
| `pick-ui-library` | Picks a frontend library for a task (charts, toasts, tables) | emilkowalski/skills |
| `animate` | Adds purposeful animation | emilkowalski/skills |
| `animation-performance` | Keeps animation smooth | emilkowalski/skills |
| `animation-vocabulary` | Names for motion patterns | emilkowalski/skills |
| `find-animation-opportunities` | Finds where motion would help | emilkowalski/skills |
| `improve-animations` | Audits and improves existing animation | emilkowalski/skills |
| `review-animations` | Reviews animation quality | emilkowalski/skills |

`.claude/agents/impeccable-*.md` are the four helper agents Impeccable uses
(asset producer, documenter, finish reviewer, manual edit applier).

## Left out on purpose

The JIJ project also has skills that are not about design. These were not copied:
`animate-expo`, `mobile-native`, `write-swift` and `vercel-react-native-skills`
(native mobile apps), `deploy-to-vercel`, `vercel-cli-with-tokens`, `vercel-optimize`,
`vercel-composition-patterns`, `vercel-react-best-practices`,
`vercel-react-view-transitions` (React and Vercel development), `ask-sonner` (one
toast library), `writing-guidelines` (prose review) and `playwright-cli` (browser
testing). Copy them from the JIJ repo the same way if the website ends up needing them.

The JIJ project's own design files (`PRODUCT.md`, `DESIGN.md`, `.impeccable/`) describe
that product, not this one, so they were not copied. Impeccable creates fresh ones for
this project when you run its `init` step.

---

Written with the assistance of Claude Opus 5.5 and Opus 5.6 (Anthropic, 2026).
