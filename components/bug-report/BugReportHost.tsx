"use client";

import { useEffect, useState, type ComponentType } from "react";
import { OPEN_BUG_REPORT, type ReportDetails } from "./open";

type DialogType = ComponentType<{ details: ReportDetails; onClose: () => void }>;

/** Sits in the root layout, so the form outlives the menu that opened it. */
export function BugReportHost() {
  const [details, setDetails] = useState<ReportDetails | null>(null);
  const [Dialog, setDialog] = useState<DialogType | null>(null);

  useEffect(() => {
    const onOpen = async (e: Event) => {
      const asked = (e as CustomEvent<ReportDetails>).detail;
      try {
        const loaded = await import("./BugReportDialog");
        setDialog(() => loaded.default);
        setDetails((open) => open ?? asked);
      } catch {
        // Its code did not load, as can happen after a new version of the site.
        // Caught here, as it would take the page below down with it.
        window.open("/tracker/bug", "_blank");
      }
    };
    window.addEventListener(OPEN_BUG_REPORT, onOpen);
    return () => window.removeEventListener(OPEN_BUG_REPORT, onOpen);
  }, []);

  return Dialog && details && <Dialog details={details} onClose={() => setDetails(null)} />;
}
