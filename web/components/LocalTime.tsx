"use client";

import { useSyncExternalStore } from "react";
import { DLNS_TIME_ZONE, formatDay, formatMatchTime } from "@/lib/format";

const noSubscription = () => () => {};

/** The viewer's time zone in the browser; null on the server, which renders DLNS time (CET) instead. */
function useTimeZone(): string | null {
  return useSyncExternalStore(
    noSubscription,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => null,
  );
}

/** A match time in the viewer's time zone, for example "Fri 18 Dec 2026, 21:00 CET". */
export function LocalTime({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  return <time dateTime={iso}>{formatMatchTime(iso, timeZone ?? DLNS_TIME_ZONE)}</time>;
}

/** The day of a match in the viewer's time zone, for example "18 Dec 2026". */
export function LocalDay({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  return <time dateTime={iso}>{formatDay(iso, timeZone ?? DLNS_TIME_ZONE)}</time>;
}
