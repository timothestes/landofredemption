"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Breadcrumb from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { LegalityDot } from "@/components/ui/LegalityDot";
import { TournamentName } from "@/components/tournament/TournamentName";
import { shortTournamentName } from "@/utils/tournament/displayName";
import { nameMatches } from "@/lib/tournament/liveRound";
import { rosterSummary, type JudgePlayer, type JudgeView as View } from "@/lib/tournament/judges";
import { getJudgeViewAction, leaveJudgingAction } from "@/app/tracker/tournaments/judge-actions";

// The submission modal reaches the whole card catalog (findCard, to group a list by type). It loads on demand,
// as on the host page, so the catalog stays out of this page's static bundle.
const SubmissionModal = dynamic(() => import("@/components/ui/SubmissionModal"), { ssr: false });

const KICKER = "text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground";

function statusLine(event: View["event"]): string {
  const status = event.hasEnded
    ? "Ended"
    : event.hasStarted
      ? `Round ${event.currentRound || 1} of ${event.nRounds || "?"}`
      : "Not started";
  return event.formatLabel ? `${status} · ${event.formatLabel}` : status;
}

/**
 * A judge's phone view of one event (design 2026-12-05 §7.2): every player, their list's deck check verdict, and
 * the list itself in the read-only submission modal. Re-read when the tab comes back into view and on Refresh;
 * no polling.
 */
export default function JudgeView({ tournamentId }: { tournamentId: string }) {
  const router = useRouter();
  const [view, setView] = useState<View | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed" | "no_access" | "playing" | "waiting">(
    "loading",
  );
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<JudgePlayer | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveFailed, setLeaveFailed] = useState(false);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    try {
      const res = await getJudgeViewAction(tournamentId);
      if (res.success === true && res.view) {
        setView(res.view);
        setState("ready");
        setRefreshFailed(false);
      } else if (res.error === "not_found" || res.error === "playing" || res.error === "not_started") {
        // Removed, never a judge, the event is gone, or a link judge now playing or waiting for the start: nothing
        // on screen is theirs to see.
        setView(null);
        setOpened(null);
        setState(res.error === "playing" ? "playing" : res.error === "not_started" ? "waiting" : "no_access");
      } else {
        throw new Error(res.error);
      }
    } catch {
      // A view already on screen stays, marked as possibly out of date.
      setState((s) => (s === "ready" ? s : "failed"));
      setRefreshFailed(true);
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, [tournamentId]);

  useEffect(() => {
    void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const leave = async () => {
    setLeaveFailed(false);
    try {
      const res = await leaveJudgingAction(tournamentId);
      if (res.success !== true) throw new Error(res.error);
      router.push("/tracker/tournaments");
    } catch {
      setLeaveFailed(true);
    }
  };

  const players = view?.players ?? [];
  const shown = query.trim() ? players.filter((p) => nameMatches(query, p.name)) : players;
  const summary = rosterSummary(players);

  return (
    <div className="flex min-h-screen w-full px-4 sm:px-5">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <Breadcrumb
          items={[
            { label: "Tournaments", href: "/tracker/tournaments" },
            ...(view
              ? [
                  {
                    label: shortTournamentName(view.event.name, { year: false }),
                    href: view.viewer === "host" ? `/tracker/tournaments/${tournamentId}` : undefined,
                  },
                ]
              : []),
          ]}
        />

        {state === "loading" && <p className="text-sm text-muted-foreground">Loading decklists…</p>}

        {state === "no_access" && (
          <div className="my-12 rounded-lg border border-border bg-card p-8 text-center">
            <h2 className="text-xl font-semibold text-foreground">You can&apos;t view this event</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Only the host and the judges they add can see its decklists. If you were judging it, the host may have
              removed you.
            </p>
            <Link
              href="/tracker/tournaments"
              className="mt-4 inline-block rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted"
            >
              Back to tournaments
            </Link>
          </div>
        )}

        {state === "playing" && (
          <div className="my-12 rounded-lg border border-border bg-card p-8 text-center">
            <h2 className="text-xl font-semibold text-foreground">You&apos;re playing in this event</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              You joined this event&apos;s judges with the invite link and then joined it as a player, so you can&apos;t
              see its decklists. If you should be judging it too, ask the host to add you by your username.
            </p>
            <Link
              href="/tracker/tournaments"
              className="mt-4 inline-block rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted"
            >
              Back to tournaments
            </Link>
          </div>
        )}

        {state === "waiting" && (
          <div className="my-12 rounded-lg border border-border bg-card p-8 text-center">
            <h2 className="text-xl font-semibold text-foreground">Lists open when the event starts</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              You joined this event&apos;s judges with the invite link, so you&apos;ll see its decklists once the host
              starts it. The host can let you in sooner from their Judges panel.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button variant="outline" className="min-h-11" disabled={refreshing} onClick={() => void load()}>
                {refreshing ? "Checking…" : "Check again"}
              </Button>
              <Link
                href="/tracker/tournaments"
                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                Back to tournaments
              </Link>
            </div>
          </div>
        )}

        {state === "failed" && (
          <div className="my-12 rounded-lg border border-border bg-card p-8 text-center">
            <p className="text-sm text-foreground">Couldn&apos;t load the decklists. Check your connection and try again.</p>
            <Button variant="outline" className="mt-4 min-h-11" disabled={refreshing} onClick={() => void load()}>
              {refreshing ? "Retrying…" : "Retry"}
            </Button>
          </div>
        )}

        {state === "ready" && view && (
          <>
            <header className="space-y-1">
              <p className={KICKER}>Judge view</p>
              <h1 className="text-xl font-bold sm:text-2xl">
                <TournamentName name={view.event.name} />
              </h1>
              <p className="text-sm text-foreground">{statusLine(view.event)}</p>
              {!view.event.formatLabel && (
                <p className="text-sm text-muted-foreground">This event has no deck format, so lists aren&apos;t checked.</p>
              )}
              <p className="text-sm text-muted-foreground">You can view every list. Only the host can change them.</p>
            </header>

            {refreshFailed && (
              <div
                role="alert"
                className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-sm text-foreground"
              >
                Couldn&apos;t refresh. What&apos;s shown may be out of date.
              </div>
            )}

            {players.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No players yet. Players and their lists show up here as they join.
              </p>
            ) : (
              <div className="space-y-3">
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a player"
                  aria-label="Find a player"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="min-h-11"
                />
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm tabular-nums text-muted-foreground">
                    {summary.withList} of {summary.total} lists in
                    {summary.flagged > 0 && ` · ${summary.flagged} flagged`}
                  </p>
                  <button
                    type="button"
                    onClick={() => void load()}
                    disabled={refreshing}
                    className="min-h-11 px-2 text-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                  >
                    {refreshing ? "Refreshing…" : "Refresh"}
                  </button>
                </div>

                {shown.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No player matches &quot;{query.trim()}&quot;.</p>
                ) : (
                  <ul className="divide-y divide-border/60 border-y border-border/60">
                    {shown.map((p) => (
                      <li key={p.participantId}>
                        <PlayerRow player={p} onOpen={() => setOpened(p)} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <footer className="pb-8 pt-2">
              {view.viewer === "judge" ? (
                <>
                  <button
                    type="button"
                    onClick={() => setLeaveOpen(true)}
                    className="min-h-11 text-sm text-muted-foreground transition-colors hover:text-destructive"
                  >
                    Stop judging this event
                  </button>
                  {leaveFailed && <p className="text-sm text-destructive">Couldn&apos;t stop judging. Try again.</p>}
                </>
              ) : (
                <Link
                  href={`/tracker/tournaments/${tournamentId}`}
                  className="inline-flex min-h-11 items-center text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  Back to the host view
                </Link>
              )}
            </footer>
          </>
        )}
      </div>

      <SubmissionModal
        open={opened !== null}
        onOpenChange={(o) => {
          if (!o) setOpened(null);
        }}
        tournamentId={tournamentId}
        participantId={opened?.participantId ?? null}
        participantName={opened?.name ?? ""}
        readOnly
      />
      <ConfirmationDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        onConfirm={() => void leave()}
        variant="destructive"
        title="Stop judging this event?"
        description="It leaves your Judging list and you lose access to its decklists. The host can add you again."
        confirmLabel="Stop judging"
        cancelLabel="Cancel"
      />
    </div>
  );
}

function PlayerRow({ player, onOpen }: { player: JudgePlayer; onOpen: () => void }) {
  const name = (
    <span className="flex min-w-0 items-baseline gap-2">
      <span className="truncate text-sm font-medium text-foreground">{player.name}</span>
      {player.dropped && <span className="shrink-0 text-xs text-muted-foreground">Dropped</span>}
    </span>
  );
  if (!player.list) {
    return (
      <div className="flex min-h-11 flex-col justify-center gap-0.5 py-2.5">
        {name}
        <span className="text-sm text-muted-foreground">No list</span>
      </div>
    );
  }
  const { deckName, mainCount, isLegal } = player.list;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-11 w-full flex-col items-start gap-0.5 py-2.5 text-left transition-colors hover:bg-muted/40"
    >
      {name}
      <span className="flex w-full min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
        <LegalityDot isLegal={isLegal} />
        <span className="truncate text-foreground">{deckName}</span>
        <span className="shrink-0 tabular-nums">· {mainCount} cards</span>
        {isLegal === false && <span className="shrink-0 text-destructive">· Flagged</span>}
      </span>
    </button>
  );
}
