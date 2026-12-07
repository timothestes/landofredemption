"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { listJudgingAction } from "@/app/tracker/tournaments/judge-actions";
import { shortTournamentName } from "@/utils/tournament/displayName";
import type { JudgingEvent } from "@/lib/tournament/judges";
import { FORMAT_CHIP, STATUS_TONE } from "./eventChips";

function statusOf(e: JudgingEvent): { kind: "not_started" | "in_progress" | "ended"; label: string } {
  if (e.hasEnded) return { kind: "ended", label: "Ended" };
  if (e.hasStarted) return { kind: "in_progress", label: `Round ${e.currentRound || 1} of ${e.nRounds || "?"}` };
  // Joined by the invite link: their lists open at the start unless the host lets them in sooner.
  if (e.listsAtStart) return { kind: "not_started", label: "Lists open at the start" };
  return { kind: "not_started", label: "Not started" };
}

/**
 * The events the signed-in user judges and has opened, above their own on the Tournaments page. Renders nothing
 * while loading, when there are none, or when the request fails: most users judge nothing, and the hosted list
 * below has its own error state for a dropped connection.
 */
export default function JudgingList() {
  const [events, setEvents] = useState<JudgingEvent[]>([]);

  useEffect(() => {
    let cancelled = false;
    listJudgingAction()
      .then((r) => {
        if (!cancelled && r.success) setEvents(r.events);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (events.length === 0) return null;

  return (
    <section aria-labelledby="judging-heading" className="mb-4">
      <h2 id="judging-heading" className="mb-2 text-lg font-semibold text-foreground">
        Judging
      </h2>
      <div className="jayden-gradient-bg overflow-hidden rounded-lg border border-border">
        <ul className="divide-y divide-border">
          {events.map((e) => {
            const status = statusOf(e);
            return (
              <li key={e.id} className="bg-card">
                <Link
                  href={`/tracker/tournaments/${e.id}/judge`}
                  prefetch={false}
                  className="flex min-h-11 items-center gap-2 px-4 py-3 transition-colors hover:bg-muted sm:px-6"
                >
                  <span className="min-w-0 flex-1 truncate font-medium text-foreground" title={e.name}>
                    {shortTournamentName(e.name, { year: false })}
                  </span>
                  {/* Dropped when the name already says it, as on the hosted list. */}
                  {e.typeLabel && !e.name.includes(e.typeLabel) && (
                    <span className={`${FORMAT_CHIP} shrink-0 whitespace-nowrap`}>{e.typeLabel}</span>
                  )}
                  <span
                    className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[status.kind]}`}
                  >
                    {status.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
