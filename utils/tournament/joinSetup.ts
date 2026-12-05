import { FORMATS, type FormatId } from "../../lib/formats";
import { canRequireDecklists } from "./categoryDefaults";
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
  /** Whether the checkbox can be used: to tick it where a list can be required, and always to untick it. */
  canToggle: boolean;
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

  // With a format a required list is deck-checked; without one it is collected unchecked, except at an
  // official draft or sealed event, whose decks are built after joining.
  const canRequire = canRequireDecklists(category, format);
  // A requirement already on is always switchable off, even where it could not be turned on now.
  const canToggle = canRequire || requireDecklists;
  let requireHint: string;
  if (!canRequire && requireDecklists) {
    requireHint =
      "Players sign in and submit a deck. Draft and sealed decks are built after joining, so untick this to let them join with a name.";
  } else if (!canRequire) {
    requireHint = `${NAME_ONLY} Draft and sealed decks are built after joining, so they aren't collected here.`;
  } else if (!requireDecklists) {
    requireHint = NAME_ONLY;
  } else if (format !== "Other") {
    requireHint = `Players sign in and submit a deck that passes deck check for ${FORMATS[format].label}.`;
  } else {
    requireHint = "Players sign in and submit a deck. There is no deck check without a format.";
  }

  return { formatControl, formatNote, canRequire, canToggle, requireHint };
}
