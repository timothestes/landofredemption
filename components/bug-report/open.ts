import type { ReportedGame } from "@/lib/bugReports/report";

/** What the form cannot see for itself. */
export interface ReportDetails {
  /** What the crash page knows about the crash. */
  error?: string;
  game?: ReportedGame;
}

export const OPEN_BUG_REPORT = "open-bug-report";

/** Opens the form on top of the page (BugReportHost), so nothing on the page is lost. */
export function openBugReport(details: ReportDetails = {}) {
  window.dispatchEvent(new CustomEvent<ReportDetails>(OPEN_BUG_REPORT, { detail: details }));
}
