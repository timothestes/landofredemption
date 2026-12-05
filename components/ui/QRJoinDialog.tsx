"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from "./dialog";
import { Button } from "./button";
import {
  setQrJoinEnabledAction,
  setUnofficialFormatAction,
  updateJoinSettingsAction,
  getJoinStatsAction,
} from "../../app/tracker/tournaments/actions";
import { FORMAT_IDS, normalizeTournamentFormat, type FormatId } from "../../lib/formats";
import { categoryDefaults, requireDecklistsDefault } from "../../utils/tournament/categoryDefaults";
import { joinSetupView } from "../../utils/tournament/joinSetup";
import { isNameFrozen } from "../../utils/tournament/naming";

// Only the columns this dialog reads/writes — callers pass the full
// tournament row (typed `any` at the page level), which satisfies this shape.
interface QRJoinTournament {
  id: string;
  code: string | null;
  deck_format: string | null;
  require_decklists: boolean | null;
  category: string | null;
}

interface QRJoinDialogProps {
  tournament: QRJoinTournament;
  isOpen: boolean;
  onClose: () => void;
  onTournamentUpdated: () => void;
}

const ERROR_MESSAGES: Record<string, string> = {
  not_found: "You don't have access to this tournament.",
  code_generation_failed: "Couldn't generate a join code — please try again.",
  invalid_format: "That format isn't valid.",
  category_no_decklists: "Draft and sealed events don't collect decklists at join.",
  not_unofficial: "This event's format comes from its category. Change it in the Settings tab.",
  decklists_submitted: "Decklists are already in. Change the format in the Settings tab.",
};

// Same field as Tournament Settings' selects, a thumb high on a phone.
const SELECT_CLASSES =
  "w-full min-h-11 bg-background border border-border text-foreground rounded-lg p-2.5 focus:outline-none focus:border-primary/60 transition-colors disabled:opacity-60 disabled:cursor-not-allowed";

// Shown when a server action throws outright (network drop, expired
// session, uncaught server exception) instead of resolving to
// {success:false, error} — and reused as friendlyError()'s fallback for any
// error code that isn't one of the known ones above.
const GENERIC_ERROR_MESSAGE = "Something went wrong — try again.";

function friendlyError(code: string): string {
  return ERROR_MESSAGES[code] ?? GENERIC_ERROR_MESSAGE;
}

function initialFormat(tournament: QRJoinTournament): FormatId | "Other" {
  // Official categories freeze the event name (e.g. "… Type 1 Unlimited
  // Tournament"), so the format is implied by the category itself. Derive it
  // from the category — not the stored deck_format, which an earlier edit
  // could have drifted from the name — so what the host sees and what the
  // deck-check enforces always agree with the name. Only free-form
  // "Unofficial" events keep a stored, host-chosen format.
  if (isNameFrozen(tournament.category)) {
    return categoryDefaults(tournament.category as string).deck_format;
  }
  return normalizeTournamentFormat(tournament.deck_format) ?? "Other";
}

// The category-based suggestion only applies before QR Join has ever been
// configured (code is null). Once enabled, `require_decklists` is an
// explicit choice the host already made through this dialog — re-deriving
// it from the category on every reopen would silently override a "no" the
// host picked on purpose.
function initialRequireDecklists(tournament: QRJoinTournament): boolean {
  if (tournament.code) return tournament.require_decklists === true;
  return tournament.require_decklists === true || requireDecklistsDefault(tournament.category);
}

export default function QRJoinDialog({
  tournament,
  isOpen,
  onClose,
  onTournamentUpdated,
}: QRJoinDialogProps) {
  const enabled = !!tournament.code;

  // Tournament Settings owns the event's category and identity. This dialog owns
  // the join knobs (code, require-decklist) plus one event setting: an
  // Unofficial event's format, saved through the same plan Settings applies.
  const [deckFormat, setDeckFormat] = useState<FormatId | "Other">(() => initialFormat(tournament));
  const [requireDecklists, setRequireDecklists] = useState<boolean>(() =>
    initialRequireDecklists(tournament)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // `checked`: the lists on record with a deck check result, which the format lock protects.
  const [stats, setStats] = useState<{ joined: number; submitted: number; checked: number }>({
    joined: 0,
    submitted: 0,
    checked: 0,
  });
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Re-sync the form with the tournament's persisted values whenever the
  // dialog opens (covers reopening after an external change). Not on a
  // deck_format change: the dialog's own format save already set both fields
  // from the server's answer, and re-running on the refetch would reset a
  // checkbox the host ticked but hasn't enabled yet.
  useEffect(() => {
    if (!isOpen) return;
    setDeckFormat(initialFormat(tournament));
    setRequireDecklists(initialRequireDecklists(tournament));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, tournament.require_decklists, tournament.category, tournament.code]);

  // Read the join/decklist counter once on open, then every 5s while a code is
  // live — never in the background. The first read runs before Enable too:
  // decks the host attached with a deck check result count toward the format lock.
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    const poll = async () => {
      const res = await getJoinStatsAction(tournament.id);
      if (!cancelled && res.success === true) {
        setStats({ joined: res.joined, submitted: res.submitted, checked: res.checked });
      }
    };
    poll();
    if (enabled) pollRef.current = setInterval(poll, 5000);

    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = null;
    };
  }, [isOpen, enabled, tournament.id]);

  const joinUrl =
    typeof window !== "undefined" && tournament.code
      ? `${window.location.origin}/join/${tournament.code}`
      : "";
  // The site's address as a player would type it, for the code-entry page.
  const joinSite = typeof window !== "undefined" ? window.location.host : "";

  const view = joinSetupView({
    category: tournament.category,
    format: deckFormat,
    requireDecklists,
    checked: stats.checked,
  });

  async function handleEnable() {
    setSaving(true);
    setError(null);
    try {
      const settingsRes = await updateJoinSettingsAction(tournament.id, {
        requireDecklists,
      });
      if (settingsRes.success === false) {
        setError(friendlyError(settingsRes.error ?? ""));
        return;
      }
      const enableRes = await setQrJoinEnabledAction(tournament.id, true);
      if (enableRes.success === false) {
        setError(friendlyError(enableRes.error ?? ""));
        return;
      }
      onTournamentUpdated();
    } catch {
      // Server actions can throw outright (network drop, expired session,
      // uncaught server exception) rather than resolving to {success:false}.
      // Without this catch, `saving` never gets reset and the dialog locks
      // up for the rest of the session.
      setError(GENERIC_ERROR_MESSAGE);
    } finally {
      setSaving(false);
    }
  }

  async function handleDisable() {
    setSaving(true);
    setError(null);
    try {
      const res = await setQrJoinEnabledAction(tournament.id, false);
      if (res.success === false) {
        setError(friendlyError(res.error ?? ""));
        return;
      }
      onTournamentUpdated();
    } catch {
      setError(GENERIC_ERROR_MESSAGE);
    } finally {
      setSaving(false);
    }
  }

  // Auto-save knob edits once QR Join is already live — there's no separate
  // "save" step once a code has been handed out. `previous` is the
  // pre-optimistic-update value so a failed or thrown save can roll the local
  // (already-changed) state back to the last-known-persisted one instead of
  // leaving the UI showing something the server never saved.
  async function handleRequireChange(checked: boolean) {
    const previous = requireDecklists;
    setRequireDecklists(checked);
    if (!enabled) return;
    setSaving(true);
    setError(null);
    try {
      const res = await updateJoinSettingsAction(tournament.id, {
        requireDecklists: checked,
      });
      if (res.success === false) {
        setError(friendlyError(res.error ?? ""));
        setRequireDecklists(previous);
        return;
      }
      onTournamentUpdated();
    } catch {
      setError(GENERIC_ERROR_MESSAGE);
      setRequireDecklists(previous);
    } finally {
      setSaving(false);
    }
  }

  // An Unofficial event's format saves at once, enabled or not: it is the
  // event's setting (Settings shows it too), not a join knob held until Enable.
  async function handleFormatChange(next: FormatId | "Other") {
    const previous = deckFormat;
    setDeckFormat(next);
    setSaving(true);
    setError(null);
    try {
      const res = await setUnofficialFormatAction(tournament.id, next);
      if (res.success === false) {
        setError(friendlyError(res.error ?? ""));
        setDeckFormat(previous);
        return;
      }
      const saved = res.deckFormat ?? next;
      setDeckFormat(saved);
      if (enabled) {
        // Live: the server's answer is the setting (the plan can turn the requirement off).
        setRequireDecklists(res.requireDecklists === true);
      } else if (
        !joinSetupView({ category: tournament.category, format: saved, requireDecklists, checked: stats.checked })
          .canRequire
      ) {
        // Not live yet: keep the host's unsaved tick unless the new format can't require a list.
        setRequireDecklists(false);
      }
      onTournamentUpdated();
    } catch {
      setError(GENERIC_ERROR_MESSAGE);
      setDeckFormat(previous);
    } finally {
      setSaving(false);
    }
  }

  function copyUrl() {
    if (!joinUrl) return;
    navigator.clipboard
      .writeText(joinUrl)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent size="md" className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>QR Join</DialogTitle>
          <DialogDescription>
            {enabled
              ? "Players can scan this code or use the link below to join."
              : "Let players join by scanning a QR code instead of you typing every name."}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5">
          {error && <p className="text-sm text-destructive">{error}</p>}

          {enabled && (
            <>
              <div className="flex flex-col items-center gap-3 py-2">
                <div className="bg-white p-3 rounded-lg border border-border">
                  <QRCodeSVG value={joinUrl} size={280} />
                </div>
                <p className="text-3xl font-mono font-bold tracking-widest text-foreground">
                  {tournament.code}
                </p>
                {/* For a player who can't scan: where the code above gets typed. */}
                <p className="text-center text-sm text-muted-foreground">
                  Or go to{" "}
                  <span className="break-all font-medium text-foreground">
                    {joinSite}/join
                  </span>{" "}
                  and enter this code.
                </p>
                <div className="w-full">
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Join link
                  </label>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      value={joinUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground"
                    />
                    <Button type="button" variant="outline" size="sm" onClick={copyUrl} className="flex-shrink-0">
                      {copied ? "Copied!" : "Copy"}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-muted/40 border border-border p-3 text-center">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Joined</p>
                  <p className="text-2xl font-semibold text-foreground tabular-nums">{stats.joined}</p>
                </div>
                <div className="rounded-lg bg-muted/40 border border-border p-3 text-center">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Decklists</p>
                  <p className="text-2xl font-semibold text-foreground tabular-nums">{stats.submitted}</p>
                </div>
              </div>
            </>
          )}

          <div className="space-y-4">
            {view.formatControl === "readonly" ? (
              <div>
                <span className="text-sm font-medium text-foreground mb-1.5 block">Format</span>
                <div className="w-full flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-2.5">
                  <span className="font-medium text-foreground">{deckFormat}</span>
                  <span className="text-xs text-muted-foreground">{view.formatNote}</span>
                </div>
              </div>
            ) : (
              <label className="block">
                <span className="text-sm font-medium text-foreground mb-1.5 block">Format</span>
                <select
                  value={deckFormat}
                  onChange={(e) => handleFormatChange(e.target.value as FormatId | "Other")}
                  disabled={view.formatControl === "locked" || saving}
                  className={SELECT_CLASSES}
                >
                  {FORMAT_IDS.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                  <option value="Other">Other</option>
                </select>
                {view.formatNote && (
                  <span className="text-xs text-muted-foreground mt-1 block">{view.formatNote}</span>
                )}
              </label>
            )}

            <label
              className={`flex items-start gap-3 rounded-lg border border-border bg-background p-3 transition-colors ${
                view.canRequire ? "cursor-pointer hover:bg-muted/40" : "opacity-60"
              }`}
            >
              <input
                type="checkbox"
                checked={requireDecklists}
                disabled={!view.canRequire || saving}
                onChange={(e) => handleRequireChange(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-2 border-border text-primary bg-card focus:outline-none focus:ring-0 flex-shrink-0"
              />
              <div className="min-w-0">
                <span className="text-sm font-medium text-foreground">
                  Require decklist to join
                </span>
                <p className="text-xs text-muted-foreground mt-0.5">{view.requireHint}</p>
              </div>
            </label>
          </div>
        </DialogBody>

        <DialogFooter className="justify-end">
          {enabled ? (
            <Button type="button" variant="outline" onClick={handleDisable} disabled={saving}>
              {saving ? "Working…" : "Disable QR Join"}
            </Button>
          ) : (
            <Button type="button" variant="success" onClick={handleEnable} disabled={saving}>
              {saving ? "Enabling…" : "Enable QR Join"}
            </Button>
          )}
          <Button type="button" variant="cancel" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
