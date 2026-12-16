import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import { TrackRecordPanel } from "@/components/TrackRecordPanel";
import { trackRecord } from "@/lib/model";

export const metadata: Metadata = { title: "Track record" };
export const revalidate = 3600;

export default async function TrackRecordPage() {
  const record = await trackRecord();
  return (
    <>
      <PageIntro title="Track record">
        <p>How the model did on DLNS maps it had not seen, compared with the simplest rule there is: always pick team 1.</p>
        <p className="text-muted">
          The test is split by time. The model learns from older maps and is tested on the newest ones ({record.testPeriod}), so it never sees a result before
          predicting it. A model is only useful if it beats always picking team 1 by more than chance would explain.
        </p>
      </PageIntro>
      <TrackRecordPanel record={record} />
    </>
  );
}
