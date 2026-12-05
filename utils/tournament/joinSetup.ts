import { FORMATS, type FormatId } from "../../lib/formats";
import { isNameFrozen } from "./naming";

// What the QR Join dialog shows for the event's format and the decklist
// requirement, kept pure so every state's wording can be tested without a DOM.

export interface JoinSetupInput {
  category: string | null;
  /** The format as the dialog shows it: derived from the category for official events, else the stored one. */
  format: FormatId | "Other";
  /** The "Require decklist to join" checkbox. */
  requireDecklists: boolean;
  /** Decklists on record that carry a deck check result (is_legal not null), player-submitted or host-attached. */
  checked: number;
}

export interface JoinSetupView {
  /** "locked": the select shows the format but is disabled. */
  formatControl: "select" | "locked" | "readonly";
  /** Under the locked select, or at the right of the read-only box. Null for an open select. */
  formatNote: string | null;
  canRequire: boolean;
  /** What players will be asked for, under the checkbox. */
  requireHint: string;
}

const NAME_ONLY = "Players will be asked for a name only.";

export function joinSetupView({ category, format, requireDecklists, checked }: JoinSetupInput): JoinSetupView {
  let formatControl: JoinSetupView["formatControl"];
  let formatNote: string | null;
  if (category === "Unofficial") {
    // Locked only where there is something to protect: lists on record that carry a verdict from
    // this format. Lists without one (an Other event's, or hand-attached before a format was picked)
    // leave it open, so a mis-picked format can be undone here.
    const locked = format !== "Other" && checked > 0;
    formatControl = locked ? "locked" : "select";
    formatNote = locked ? "Decklists are already in. Change the format in the Settings tab." : null;
  } else {
    // An official category implies its format; an event with no category gets one in Settings.
    formatControl = "readonly";
    formatNote = isNameFrozen(category) ? "Set by the category" : "Set in the Settings tab";
  }

  // A required list has to pass a deck check, so it needs a format to check against.
  const canRequire = format !== "Other";
  let requireHint: string;
  if (format !== "Other") {
    requireHint = requireDecklists
      ? `Players sign in and submit a deck that passes deck check for ${FORMATS[format].label}.`
      : NAME_ONLY;
  } else if (category === "Unofficial") {
    requireHint = `${NAME_ONLY} Pick a format above to require a decklist.`;
  } else if (isNameFrozen(category)) {
    requireHint = `${NAME_ONLY} This category has no deck check.`;
  } else {
    requireHint = `${NAME_ONLY} Set a format in the Settings tab to require a decklist.`;
  }

  return { formatControl, formatNote, canRequire, requireHint };
}
