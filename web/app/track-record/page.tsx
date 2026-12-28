import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import { TrackRecordPanel } from "@/components/TrackRecordPanel";
import { modelExport } from "@/lib/data";

export const metadata: Metadata = { title: "Track record" };

export default function TrackRecordPage() {
  const record = modelExport.trackRecord;
  return (
    <>
      <PageIntro title="Track record">
        <p>How the model did on DLNS maps it had not seen, compared with the simplest rule there is: always pick team 1.</p>
        <p className="text-muted">
          The test covers the newest maps ({record.testPeriod}). Each chance uses only what was known the day before the match, so the model never sees a result
          before predicting it. Maps where a team had played fewer than 3 DLNS maps are left out, because the site shows no chance for those. A model is only
          useful if it beats always picking team 1 by more than chance would explain.
        </p>
      </PageIntro>
      <TrackRecordPanel record={record} />
    </>
  );
}
