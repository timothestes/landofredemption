"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import {
  addJudgeAction,
  letJudgeInAction,
  listJudgesAction,
  newJudgeLinkAction,
  removeJudgeAction,
  turnOffJudgeLinkAction,
} from "@/app/tracker/tournaments/judge-actions";
import type { JudgeRow } from "@/lib/tournament/judges";
import { judgeInviteUrl } from "@/lib/tournament/judgeInvites";

type Message = { tone: "error" | "warn" | "note"; text: string };

const TONE: Record<Message["tone"], string> = {
  error: "text-destructive",
  warn: "text-amber-600 dark:text-amber-400",
  note: "text-muted-foreground",
};

/**
 * The host adds and removes the event's judges (design 2026-12-05 §7.1). Its own card under Tournament Settings:
 * a judge is added the moment Add is pressed, while the settings form waits for Save.
 */
export default function JudgesPanel({ tournamentId }: { tournamentId: string }) {
  const [judges, setJudges] = useState<JudgeRow[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "failed">("loading");
  const [username, setUsername] = useState("");
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  // A username the host must confirm because that account plays in this event.
  const [confirmPlayer, setConfirmPlayer] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [removeFailed, setRemoveFailed] = useState<string | null>(null);
  const [copied, setCopied] = useState<"page" | "invite" | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The invite link (design 2026-12-06 §6.7).
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [eventStarted, setEventStarted] = useState(false);
  const [eventEnded, setEventEnded] = useState(false);
  // "Let them see lists now" on a link judge's row: in flight, failed, or waiting on the player warning.
  const [letting, setLetting] = useState<string | null>(null);
  const [letInFailed, setLetInFailed] = useState<string | null>(null);
  const [confirmLetIn, setConfirmLetIn] = useState<string | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [confirmLink, setConfirmLink] = useState<"reset" | "off" | null>(null);

  const load = useCallback(async () => {
    setLoadState("loading");
    try {
      const res = await listJudgesAction(tournamentId);
      if (res.success !== true) throw new Error(res.error);
      setJudges(res.judges);
      setLinkToken(res.linkToken);
      setEventStarted(res.eventStarted);
      setEventEnded(res.eventEnded);
      setLoadState("ready");
    } catch {
      setLoadState("failed");
    }
  }, [tournamentId]);

  useEffect(() => {
    void load();
    return () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, [load]);

  const add = async (allowPlayer: boolean) => {
    const typed = (allowPlayer ? confirmPlayer : username)?.trim();
    if (!typed || adding) return;
    setAdding(true);
    setMessage(null);
    try {
      const res = await addJudgeAction(tournamentId, typed, allowPlayer ? { allowPlayer: true } : undefined);
      setConfirmPlayer(null);
      if (res.success === true && res.judge) {
        const judge = res.judge;
        // An existing row is replaced: adding a link joiner by name clears their "Joined by link" mark.
        setJudges((prev) =>
          prev.some((j) => j.userId === judge.userId)
            ? prev.map((j) => (j.userId === judge.userId ? judge : j))
            : [...prev, judge],
        );
        setUsername("");
        setMessage({ tone: "note", text: "Added. Send them the judge link below." });
      } else if (res.error === "is_player") {
        setConfirmPlayer(res.username ?? typed);
      } else if (res.error === "user_not_found") {
        setMessage({
          tone: "error",
          text: `No account has the username "${typed}". Check the spelling with them. If they don't have a username, send them the invite link below.`,
        });
      } else if (res.error === "is_host") {
        setMessage({ tone: "error", text: "That's you. As the host you already see every list." });
      } else if (res.error === "too_many_judges") {
        setMessage({ tone: "error", text: "An event can have up to 20 judges. Remove one to add another." });
      } else {
        setMessage({ tone: "error", text: "Couldn't add the judge. Try again." });
      }
    } catch {
      setMessage({ tone: "error", text: "Couldn't add the judge. Try again." });
    } finally {
      setAdding(false);
    }
  };

  const remove = async (userId: string) => {
    if (removing) return;
    setRemoving(userId);
    setRemoveFailed(null);
    try {
      const res = await removeJudgeAction(tournamentId, userId);
      if (res.success !== true) throw new Error(res.error);
      setJudges((prev) => prev.filter((j) => j.userId !== userId));
      // The removal blocks only that account. Anyone they pass the link to can still use it.
      setMessage(linkToken && !eventEnded ? { tone: "note", text: "Removed. If they have the invite link, reset it." } : null);
    } catch {
      setRemoveFailed(userId);
    } finally {
      setRemoving(null);
    }
  };

  // The host chooses a link judge from their row, so it works with no username. A player gets the same warning
  // as adding them by username.
  const letIn = async (userId: string, allowPlayer: boolean) => {
    if (letting) return;
    setLetting(userId);
    setLetInFailed(null);
    setConfirmLetIn(null);
    try {
      const res = await letJudgeInAction(tournamentId, userId, allowPlayer ? { allowPlayer: true } : undefined);
      if (res.success === true && res.judge) {
        const judge = res.judge;
        setJudges((prev) => prev.map((j) => (j.userId === judge.userId ? judge : j)));
      } else if (res.error === "is_player") {
        setConfirmLetIn(userId);
      } else if (res.error === "not_found") {
        // No longer a judge here: they left, or another tab removed them.
        setJudges((prev) => prev.filter((j) => j.userId !== userId));
      } else {
        throw new Error(res.error);
      }
    } catch {
      setLetInFailed(userId);
    } finally {
      setLetting(null);
    }
  };

  const judgePath = `/tracker/tournaments/${tournamentId}/judge`;
  const copyLink = async (which: "page" | "invite", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard refused: the link is on screen to copy by hand.
    }
  };

  // Create and Reset are the same call: a new token, and the old link stops working.
  const newLink = async (failText: string) => {
    if (linkBusy) return;
    setLinkBusy(true);
    setLinkError(null);
    try {
      const res = await newJudgeLinkAction(tournamentId);
      if (res.success === true && res.token) setLinkToken(res.token);
      else if (res.error === "ended") setEventEnded(true);
      else setLinkError(failText);
    } catch {
      setLinkError(failText);
    } finally {
      setLinkBusy(false);
    }
  };

  const turnOffLink = async () => {
    if (linkBusy) return;
    setLinkBusy(true);
    setLinkError(null);
    try {
      const res = await turnOffJudgeLinkAction(tournamentId);
      if (res.success !== true) throw new Error(res.error);
      setLinkToken(null);
    } catch {
      setLinkError("Couldn't turn off the link. Try again.");
    } finally {
      setLinkBusy(false);
    }
  };

  const inviteUrl = linkToken && typeof window !== "undefined" ? judgeInviteUrl(window.location.origin, linkToken) : null;

  return (
    <div className="mx-auto mt-6 w-full max-w-[800px]">
      <section aria-labelledby="judges-heading" className="rounded-xl border border-border bg-card p-4 sm:p-6">
        <h3 id="judges-heading" className="text-lg font-semibold text-foreground">
          Judges
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Judges can open every player&apos;s submitted decklist, its deck check result and the PDF. They can&apos;t
          change anything. They keep access until you remove them, including after the event ends.
        </p>

        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add(false);
          }}
        >
          <Input
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setConfirmPlayer(null);
            }}
            placeholder="Their site username"
            aria-label="Judge's site username"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            maxLength={41}
            className="min-h-11 sm:min-h-10"
          />
          <Button
            type="submit"
            variant="outline"
            disabled={adding || username.trim() === ""}
            className="min-h-11 shrink-0 sm:min-h-10"
          >
            {adding ? "Adding…" : "Add judge"}
          </Button>
        </form>

        {confirmPlayer && (
          <div role="alert" className="mt-2 space-y-2">
            <p className="text-sm text-amber-600 dark:text-amber-400">
              {confirmPlayer} is playing in this event. As a judge they would see their opponents&apos; lists.
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={adding}
                onClick={() => void add(true)}
                className="min-h-11"
              >
                {adding ? "Adding…" : "Add anyway"}
              </Button>
              <button
                type="button"
                onClick={() => setConfirmPlayer(null)}
                className="min-h-11 px-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {message && (
          <p role={message.tone === "error" ? "alert" : "status"} className={`mt-2 text-sm ${TONE[message.tone]}`}>
            {message.text}
          </p>
        )}

        <div className="mt-4">
          {loadState === "loading" && <p className="text-sm text-muted-foreground">Loading judges…</p>}
          {loadState === "failed" && (
            <div className="flex items-center gap-3">
              <p className="text-sm text-destructive">Couldn&apos;t load judges.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void load()} className="min-h-11">
                Try again
              </Button>
            </div>
          )}
          {loadState === "ready" && judges.length === 0 && <p className="text-sm text-muted-foreground">No judges yet.</p>}
          {loadState === "ready" && judges.length > 0 && (
            <ul className="divide-y divide-border/60 border-y border-border/60">
              {judges.map((j) => {
                // A link judge sees lists only once the event starts, and none while they play (design §6.3).
                const waiting = j.viaLink && !j.isPlayer && !eventStarted;
                const canLetIn = j.viaLink && (j.isPlayer || !eventStarted);
                return (
                  <li key={j.userId} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <span className="min-w-0 truncate text-sm font-medium text-foreground">
                      {j.username ? `@${j.username}` : "Account without a username"}
                    </span>
                    {j.viaLink && <span className="text-xs text-muted-foreground">Joined by link</span>}
                    {j.isPlayer && (
                      <span className="text-xs text-amber-600 dark:text-amber-400">
                        {j.viaLink ? "Playing, so they can't see lists" : "Also playing"}
                      </span>
                    )}
                    {waiting && <span className="text-xs text-muted-foreground">Sees lists once the event starts</span>}
                    {!j.accepted && <span className="text-xs text-muted-foreground">Hasn&apos;t opened the link yet</span>}
                    <span className="ml-auto flex items-center gap-2">
                      {letInFailed === j.userId && (
                        <span className="text-xs text-destructive">Couldn&apos;t let them in. Try again.</span>
                      )}
                      {removeFailed === j.userId && (
                        <span className="text-xs text-destructive">Couldn&apos;t remove. Try again.</span>
                      )}
                      {canLetIn && (
                        <button
                          type="button"
                          onClick={() => void letIn(j.userId, false)}
                          disabled={letting !== null}
                          className="min-h-11 px-2 text-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                        >
                          {letting === j.userId ? "Letting in…" : "Let them see lists now"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void remove(j.userId)}
                        disabled={removing !== null}
                        className="min-h-11 px-2 text-sm text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                      >
                        {removing === j.userId ? "Removing…" : "Remove"}
                      </button>
                    </span>
                    {confirmLetIn === j.userId && (
                      <div role="alert" className="w-full space-y-2 pb-1">
                        <p className="text-sm text-amber-600 dark:text-amber-400">
                          {j.username ? `@${j.username}` : "This account"} is playing in this event. As a judge they
                          would see their opponents&apos; lists.
                        </p>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={letting !== null}
                            onClick={() => void letIn(j.userId, true)}
                            className="min-h-11"
                          >
                            {letting === j.userId ? "Letting in…" : "Add anyway"}
                          </Button>
                          <button
                            type="button"
                            onClick={() => setConfirmLetIn(null)}
                            className="min-h-11 px-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {/* Under the list rather than in each row, so a row still fits a phone. */}
          {loadState === "ready" && judges.some((j) => j.viaLink && (j.isPlayer || !eventStarted)) && (
            <p className="mt-2 text-xs text-muted-foreground">
              Once you let someone in, they keep access if they register to play.
            </p>
          )}
        </div>

        <div className="mt-4">
          <p className="text-sm font-medium text-foreground">Judge page link, only works for judges you&apos;ve added</p>
          <div className="mt-1 flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={judgePath}>
              {judgePath}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void copyLink("page", `${window.location.origin}${judgePath}`)}
              className="min-h-11 shrink-0 sm:min-h-9"
            >
              {copied === "page" ? "Copied" : "Copy link"}
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            The event shows up in their Judging list once they open it.
          </p>
        </div>

        <div className="mt-5">
          <p className="text-sm font-medium text-foreground">Invite link, anyone with it can join</p>
          {eventEnded ? (
            <p className="mt-1 text-xs text-muted-foreground">
              The invite link stopped working when the event ended. Add judges by username instead.
            </p>
          ) : (
            <>
              {loadState === "ready" && inviteUrl && (
                <>
                  <div className="mt-1 flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={inviteUrl}>
                      {inviteUrl}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void copyLink("invite", inviteUrl)}
                      className="min-h-11 shrink-0 sm:min-h-9"
                    >
                      {copied === "invite" ? "Copied" : "Copy link"}
                    </Button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={linkBusy}
                      onClick={() => setConfirmLink("reset")}
                      className="min-h-11 pr-2 text-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                    >
                      Reset link
                    </button>
                    <button
                      type="button"
                      disabled={linkBusy}
                      onClick={() => setConfirmLink("off")}
                      className="min-h-11 px-2 text-sm text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                    >
                      Turn off
                    </button>
                  </div>
                </>
              )}
              {loadState === "ready" && !linkToken && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={linkBusy}
                  onClick={() => void newLink("Couldn't create the link. Try again.")}
                  className="mt-2 min-h-11 sm:min-h-9"
                >
                  {linkBusy ? "Creating…" : "Create invite link"}
                </Button>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                Send it only to people you want judging. They choose a username if they don&apos;t have one, and
                they&apos;re marked &ldquo;Joined by link&rdquo;. If you don&apos;t recognise someone marked that way,
                remove them and reset the link. They see lists once the event starts, unless you let them in sooner.
                It stops working once you end the event.
              </p>
            </>
          )}
          {linkError && (
            <p role="alert" className="mt-1 text-sm text-destructive">
              {linkError}
            </p>
          )}
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          Players who joined with an account are detected as playing. Players who joined without an account, or
          whose names you typed in, are not.
        </p>
      </section>

      <ConfirmationDialog
        open={confirmLink === "reset"}
        onOpenChange={(open) => !open && setConfirmLink(null)}
        onConfirm={() => void newLink("Couldn't reset the link. Try again.")}
        variant="warning"
        title="Reset the invite link?"
        description="The current link stops working. Judges who already joined keep their access. Send the new link to anyone who hasn't joined yet."
        confirmLabel="Reset link"
      />
      <ConfirmationDialog
        open={confirmLink === "off"}
        onOpenChange={(open) => !open && setConfirmLink(null)}
        onConfirm={() => void turnOffLink()}
        variant="warning"
        title="Turn off the invite link?"
        description="The link stops working. Judges who already joined keep their access."
        confirmLabel="Turn off"
      />
    </div>
  );
}
