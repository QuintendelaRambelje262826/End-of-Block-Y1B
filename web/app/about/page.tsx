import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/PageIntro";
import { dataset, modelExport } from "@/lib/data";
import { MIN_MAPS_FOR_RATE, formatDay } from "@/lib/format";
import { TOO_LITTLE_MAPS } from "@/lib/prediction";

export const metadata: Metadata = { title: "About" };

const h2 = "text-title font-semibold";
const section = "section-x-sm flex flex-col gap-3 rounded bg-surface py-6";

/** Method, sources and the disclaimer. */
export default function AboutPage() {
  const { testMaps, testPeriod, modelCorrect, baselineCorrect } = modelExport.trackRecord;
  const share = (right: number) => `${Math.round((right / testMaps) * 100)}%`;
  return (
    <>
      <PageIntro title="About">
        <p>
          A fan-made tool for the Night Shift Hackathon. For any two Deadlock Night Shift (DLNS) teams it shows who is favoured, by how much and why, and how each
          pick in the draft moves that chance. It also shows how often the model has been right.
        </p>
      </PageIntro>

      <section aria-labelledby="data-h" className={section}>
        <h2 id="data-h" className={h2}>
          The data
        </h2>
        <p>
          Teams, matches, drafts and results come from <a href="https://liquipedia.net/deadlock/">Liquipedia</a>, under{" "}
          <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>. We corrected mistakes that we could check against the game&apos;s own records,
          and worked out the statistics ourselves. Player stats, ranks, hero portraits and ranked win rates come from the{" "}
          <a href="https://deadlock-api.com/">Deadlock API</a>, a community project that is not endorsed by Valve.
        </p>
        <p>
          Liquipedia gives the order of each team&apos;s bans and picks, but not which team began. That part of a finished draft is our estimate. It makes no difference
          to the chance after the whole draft.
        </p>
        <p className="text-muted">
          Two kinds of numbers are kept apart everywhere: DLNS matches, and public ranked games. DLNS team and hero stats count this season
          {dataset.seasonStart ? `, from ${formatDay(dataset.seasonStart)}` : ""}. A rate is only shown as a percentage once it rests on at least {MIN_MAPS_FOR_RATE} maps.
        </p>
      </section>

      <section aria-labelledby="model-h" className={section}>
        <h2 id="model-h" className={h2}>
          The model
        </h2>
        <p>
          Every player has a rating that goes up after a win and down after a loss, like an Elo rating in chess. A team is as strong as the average of its three best
          players, and every picked hero adds or takes away a few points. A ban does not change the chance itself, it only takes a hero away. The difference between the
          two teams gives the chance to win a map. The model uses the last known line-up of a team, so it notices a transfer once the new players have played.
        </p>
        <p>
          We tested it on {testMaps} maps from {testPeriod}: every map with known picks where both teams had played at least {TOO_LITTLE_MAPS} DLNS maps 24 hours before
          the match. With only what was known by then, it picked the winner {share(modelCorrect)} of the time. Always picking team 1 was right {share(baselineCorrect)} of the
          time. See the <Link href="/track-record">track record</Link>.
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
            The likely range of a win chance comes from calculating the ratings 200 times again, each time as if other match days had been played. In 8 out of 10 of
            those times the chance is inside the range.
          </li>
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
          Fan project for the Night Shift Hackathon. Not affiliated with Valve, Deadlock Night Shift or Liquipedia. Deadlock is a trademark of Valve Corporation. Hero
          art and rank badges are by Valve, shown through the Deadlock API.
        </p>
        <p>Win chances are statistical estimates, not betting advice.</p>
      </section>
    </>
  );
}
