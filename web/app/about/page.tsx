import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/PageIntro";

export const metadata: Metadata = { title: "About" };

const h2 = "text-title font-semibold";
const section = "section-x-sm flex flex-col gap-3 rounded bg-surface py-6";

/** Method, sources and the full disclaimer (build brief, sections 2 and 13). */
export default function AboutPage() {
  return (
    <>
      <PageIntro title="About">
        <p>
          A fan-made tool for the DLNS hackathon. For each Deadlock Night Shift match it shows which team is favoured, by how much and why, and how each ban
          and pick in the draft moves that chance. It also shows, honestly, how often the model has been right.
        </p>
      </PageIntro>

      <section aria-labelledby="data-h" className={section}>
        <h2 id="data-h" className={h2}>
          The data
        </h2>
        <p>
          DLNS teams, matches, drafts and results come from SLMN.GG (<a href="https://dlns.slmn.gg/">dlns.slmn.gg</a>). Hero names, portraits, rank badges and
          ranked win rates come from the Deadlock API (<a href="https://deadlock-api.com/">deadlock-api.com</a>), a community project that is not endorsed by
          Valve.
        </p>
        <p className="text-muted">
          Two scopes are kept apart everywhere: &quot;DLNS only&quot; for tournament numbers, and &quot;Ranked games, Phantom and up (Deadlock API)&quot; for
          public matchmaking. A rate is only shown as a percentage once it rests on at least 5 maps.
        </p>
      </section>

      <section aria-labelledby="model-h" className={section}>
        <h2 id="model-h" className={h2}>
          The model
        </h2>
        <p>
          A teammate builds the model. It estimates each team&apos;s chance to win a map from the teams&apos; DLNS results and the draft. It is tested on the
          newest maps, which it never saw while learning, and compared with the simplest rule: team 1 always wins, which is right on 64% of DLNS maps. See the{" "}
          <Link href="/track-record">track record</Link>.
        </p>
      </section>

      <section aria-labelledby="numbers-h" className={section}>
        <h2 id="numbers-h" className={h2}>
          How the numbers are worked out
        </h2>
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>Win chances are whole percentages from 1% to 99%. A match is never certain.</li>
          <li>
            The series chance comes from the map chances, treating maps as independent. The map being drafted uses its own chance, which includes the draft so
            far. Maps that have not been drafted yet use the chance before any draft, so one good draft is not counted three times.
          </li>
          <li>
            Words always sit beside a number: a coin flip is 50 to 55%, a slight edge 56 to 65%, favoured 66 to 80%, and a strong favourite above 80%.
          </li>
          <li>&quot;2 times in 3&quot; rounds the chance to the nearest simple fraction, and the underdog&apos;s chance is always given too.</li>
          <li>
            Likely ranges on the track record are 95% intervals (the Wilson score interval). When two ranges overlap, the difference between them may be luck.
          </li>
          <li>The Brier score is the average squared gap between the chance given and what happened: 0 is perfect, and always saying 50% scores 0.25.</li>
        </ul>
      </section>

      <section aria-labelledby="sources-h" className={section}>
        <h2 id="sources-h" className={h2}>
          Sources
        </h2>
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>
            Gigerenzer, G., &amp; Hoffrage, U. (1995). How to improve Bayesian reasoning without instruction: Frequency formats. <em>Psychological Review</em>,
            102(4), 684-704. <a href="https://doi.org/10.1037/0033-295X.102.4.684">doi.org/10.1037/0033-295X.102.4.684</a>
          </li>
          <li>
            Wilson, E. B. (1927). Probable inference, the law of succession, and statistical inference. <em>Journal of the American Statistical Association</em>,
            22(158), 209-212. <a href="https://doi.org/10.1080/01621459.1927.10502953">doi.org/10.1080/01621459.1927.10502953</a>
          </li>
          <li>
            Brier, G. W. (1950). Verification of forecasts expressed in terms of probability. <em>Monthly Weather Review</em>, 78(1), 1-3.{" "}
            <a href="https://doi.org/10.1175/1520-0493(1950)078%3C0001:VOFEIT%3E2.0.CO;2">doi.org/10.1175/1520-0493(1950)078&lt;0001:VOFEIT&gt;2.0.CO;2</a>
          </li>
          <li>
            Deadlock API documentation: <a href="https://api.deadlock-api.com/openapi.json">api.deadlock-api.com/openapi.json</a>
          </li>
        </ul>
      </section>

      <section aria-labelledby="legal-h" className={section}>
        <h2 id="legal-h" className={h2}>
          Disclaimer
        </h2>
        <p>
          Fan project for the DLNS hackathon. Not affiliated with Valve or SLMN.GG. Deadlock is a trademark of Valve Corporation. Hero art and rank badges are by
          Valve, shown through the Deadlock API.
        </p>
        <p>Win chances are statistical estimates, not betting advice. The site shows no odds and links to no betting sites.</p>
        <p className="text-muted">&quot;DLNS Predictor&quot; is a working name until the DLNS organisers agree to it.</p>
      </section>
    </>
  );
}
