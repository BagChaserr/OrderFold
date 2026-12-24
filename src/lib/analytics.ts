/**
 * Privacy-conscious analytics hook. Events carry a name and a few fixed labels, never order
 * contents, names, file names or IDs. Nothing is sent until a provider registers a sink.
 */
export type AnalyticsEvent =
  | { name: "landing_view"; page: string }
  | { name: "sample_started"; sample: string }
  | { name: "upload_completed"; kind: "csv" | "tsv" | "xlsx" | "paste"; layout: string }
  | { name: "validation_completed" }
  | { name: "first_export"; format: string }
  | { name: "account_created" }
  | { name: "upgrade_clicked"; plan: string }
  | { name: "subscription_started"; plan: string };

type Sink = (event: AnalyticsEvent) => void;
const sinks = new Set<Sink>();

export function registerAnalytics(sink: Sink): () => void {
  sinks.add(sink);
  return () => sinks.delete(sink);
}

export function track(event: AnalyticsEvent): void {
  if (
    typeof navigator !== "undefined" &&
    (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl
  )
    return;
  for (const sink of sinks) {
    try {
      sink(event);
    } catch {
      // Analytics must never interrupt someone's order.
    }
  }
}

export function trackOnce(event: AnalyticsEvent): void {
  try {
    const key = `orderfold:tracked:${event.name}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch {
    return;
  }
  track(event);
}
