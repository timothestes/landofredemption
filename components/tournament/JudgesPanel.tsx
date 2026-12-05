"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addJudgeAction, listJudgesAction, removeJudgeAction } from "@/app/tracker/tournaments/judge-actions";
import type { JudgeRow } from "@/lib/tournament/judges";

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
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setLoadState("loading");
    try {
      const res = await listJudgesAction(tournamentId);
      if (res.success !== true) throw new Error(res.error);
      setJudges(res.judges);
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
        setJudges((prev) => (prev.some((j) => j.userId === judge.userId) ? prev : [...prev, judge]));
        setUsername("");
        setMessage({ tone: "note", text: "Added. Send them the judge link below." });
      } else if (res.error === "is_player") {
        setConfirmPlayer(res.username ?? typed);
      } else if (res.error === "user_not_found") {
        setMessage({
          tone: "error",
          text: `No account has the username "${typed}". Check the spelling with them. They may need to set a username first: My Decks asks for one when they make a deck public.`,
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
    } catch {
      setRemoveFailed(userId);
    } finally {
      setRemoving(null);
    }
  };

  const judgePath = `/tracker/tournaments/${tournamentId}/judge`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${judgePath}`);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard refused: the path is on screen to copy by hand.
    }
  };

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
              {judges.map((j) => (
                <li key={j.userId} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="min-w-0 truncate text-sm font-medium text-foreground">
                    {j.username ? `@${j.username}` : "Account without a username"}
                  </span>
                  {j.isPlayer && <span className="text-xs text-amber-600 dark:text-amber-400">Also playing</span>}
                  {!j.accepted && <span className="text-xs text-muted-foreground">Hasn&apos;t opened the link yet</span>}
                  <span className="ml-auto flex items-center gap-2">
                    {removeFailed === j.userId && (
                      <span className="text-xs text-destructive">Couldn&apos;t remove. Try again.</span>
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
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm font-medium text-foreground">Judge link</span>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={judgePath}>
            {judgePath}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => void copyLink()} className="min-h-11 sm:min-h-9">
            {copied ? "Copied" : "Copy link"}
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Send this link to your judges. The event shows up in their Judging list once they open it.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Players who joined with an account are detected as playing. Players who joined without an account, or
          whose names you typed in, are not.
        </p>
      </section>
    </div>
  );
}
