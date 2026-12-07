"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { withoutFragment } from "@/lib/analytics/withoutFragment";

// Both send location.href by default, fragment included, and the judge invite link keeps its secret there.
// The functions live at module level so their identity never changes between renders.
const analyticsBeforeSend = (event: BeforeSendEvent) => ({ ...event, url: withoutFragment(event.url) });
const speedInsightsBeforeSend = <E extends { url: string }>(event: E) => ({ ...event, url: withoutFragment(event.url) });

export default function VercelInsights() {
  return (
    <>
      <Analytics beforeSend={analyticsBeforeSend} />
      <SpeedInsights beforeSend={speedInsightsBeforeSend} />
    </>
  );
}
