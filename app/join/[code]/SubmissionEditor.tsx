"use client";

// Brought in with dynamic() from the join page: the list editor loads the card catalog.
import { useEffect, useMemo, useRef, useState } from "react";
import DecklistEditor from "@/components/tournament/DecklistEditor";
import type { DeckSnapshotCard } from "@/lib/tournament/deckSubmission";
import { sameCards, zoneTotals } from "@/lib/tournament/snapshotEdit";
import type { DeckCheckIssue } from "@/utils/deckcheck/types";
import { getMySubmissionAction, updateMySubmissionAction } from "../actions";

interface Props {
  code: string;
  /** The event has a format, so the edited list is deck-checked before it replaces the one on record. */
  checked: boolean;
  /** The edited list was accepted: the page reloads what it shows. */
  onSaved: () => void;
  onCancel: () => void;
}

const MESSAGES: Record<string, string> = {
  started: "This event has started, so the decklist is locked.",
  not_joined: "You're not registered for this event anymore.",
  not_signed_in: "Sign in again to change your decklist.",
};

/**
 * The player's submitted list, open for touching up: change a card, a printing or a count, then hand it in again.
 * On an event with a format it is checked first, and the list on record stays as it was until the edited one
 * passes. The deck_illegal answer is handled either way: the host can set a format while the editor is open.
 */
export default function SubmissionEditor({ code, checked, onSaved, onCancel }: Props) {
  const [original, setOriginal] = useState<DeckSnapshotCard[] | null>(null);
  const [cards, setCards] = useState<DeckSnapshotCard[]>([]);
  // `retry` is false when asking again cannot help (the event started, the player was removed or signed out).
  const [loadError, setLoadError] = useState<{ message: string; retry: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [issues, setIssues] = useState<{ list: DeckCheckIssue[]; checked: DeckSnapshotCard[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    let live = true;
    getMySubmissionAction(code)
      .then((res) => {
        if (!live) return;
        if (res.success === true) {
          setOriginal(res.cards);
          setCards(res.cards);
        } else if (MESSAGES[res.error]) {
          setLoadError({ message: MESSAGES[res.error], retry: false });
        } else {
          setLoadError({ message: "Couldn't load your decklist.", retry: true });
        }
      })
      .catch(() => live && setLoadError({ message: "Couldn't load your decklist.", retry: true }));
    return () => {
      live = false;
    };
  }, [code, attempt]);

  const totals = useMemo(() => zoneTotals(cards), [cards]);
  const changed = original !== null && !sameCards(original, cards);

  const submit = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      const res = await updateMySubmissionAction(code, cards);
      if (res.success === true) return onSaved();
      if (res.error === "deck_illegal") setIssues({ list: res.issues ?? [], checked: cards });
      else setError(MESSAGES[res.error] ?? "Something went wrong. Try again.");
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  // The page hides its own buttons while the editor is open, so a failed load needs its way out here.
  if (loadError) {
    const outButton =
      "min-h-11 flex-1 rounded-lg border border-border bg-card px-4 text-sm font-medium transition-colors hover:bg-muted focus:outline-none";
    return (
      <div className="mt-3">
        <p className="text-sm text-foreground">{loadError.message}</p>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={onCancel} className={outButton}>
            Cancel
          </button>
          {loadError.retry && (
            <button
              type="button"
              onClick={() => {
                setLoadError(null);
                setAttempt((n) => n + 1);
              }}
              className={outButton}
            >
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }
  if (original === null) return <p className="mt-3 text-sm text-muted-foreground">Loading your decklist…</p>;

  const errors = issues ? issues.list.filter((i) => i.type === "error") : [];
  // The issues describe the list as it was checked: after an edit they stay up, marked as the last check.
  const stale = issues !== null && issues.checked !== cards;

  return (
    <div className="mt-3 space-y-3">
      <p className="text-xs text-muted-foreground">
        Tap a card&apos;s name to swap it, or use − and + to change how many. Your current decklist stays until
        {checked ? " the edited one passes." : " you resubmit."}
      </p>

      {/* Past the card's padding on a phone, as the photo tab's rows run: card names need the width. */}
      <div className="-mx-3 sm:mx-0">
        <DecklistEditor cards={cards} onChange={setCards} editable={!saving} />
      </div>

      {errors.length > 0 && (
        <div
          className={`rounded-md border border-border border-l-2 border-l-amber-500 bg-muted/40 p-3 text-sm ${stale ? "opacity-70" : ""}`}
        >
          <p className="font-medium text-foreground">
            {stale
              ? "From your last check. Press the button to check again."
              : `${errors.length} ${errors.length === 1 ? "thing" : "things"} to fix before this deck passes`}
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {errors.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Stays in view down a long list: the counts the deck check goes by, and the way out. */}
      <div className="sticky bottom-0 z-10 -mx-3 border-t border-border bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        <p aria-live="polite" className="pb-2 text-sm tabular-nums text-muted-foreground">
          Main {totals.main} · Reserve {totals.reserve}
        </p>
        {error && <p className="pb-2 text-sm text-amber-600 dark:text-amber-400">{error}</p>}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="min-h-11 flex-1 rounded-lg border border-border bg-card px-4 text-sm font-medium transition-colors hover:bg-muted focus:outline-none disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={saving || !changed}
            className="min-h-11 flex-[2] rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none disabled:opacity-50"
          >
            {saving ? (checked ? "Checking…" : "Saving…") : checked ? "Check and resubmit" : "Resubmit"}
          </button>
        </div>
      </div>
    </div>
  );
}
