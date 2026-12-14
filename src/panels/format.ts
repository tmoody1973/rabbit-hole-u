/** "Sep 3, 2026" from an ISO timestamp, in UTC so the day never shifts with the viewer's zone. */
export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
