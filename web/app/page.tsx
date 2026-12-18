import { PredictPage } from "@/components/predict/PredictPage";
import { matchesLite } from "@/lib/data";
import { upcomingMatch } from "@/lib/teams";

// Heroes, ranks and ranked win rates are cached for a day; the page is rebuilt at most once an hour.
export const revalidate = 3600;

/** The Predict page for the next DLNS match. */
export default function HomePage() {
  const matches = matchesLite();
  return <PredictPage match={upcomingMatch(matches)} matches={matches} />;
}
