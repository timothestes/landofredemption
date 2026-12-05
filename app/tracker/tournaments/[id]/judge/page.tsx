import type { Metadata } from "next";
import JudgeView from "./JudgeView";

// A judge's read-only view of one event's submitted decklists. /tracker is sign-in-gated by middleware; who may
// see this event is decided by getJudgeViewAction (design 2026-12-05).
export const metadata: Metadata = {
  title: "Judge view",
  robots: { index: false, follow: false },
};

export default async function JudgePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <JudgeView tournamentId={id} />;
}
