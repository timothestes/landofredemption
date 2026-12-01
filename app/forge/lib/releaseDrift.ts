// What the promote preflight warns about before anything freezes: cards whose current
// draft is not what Promote would ship, and per-card issues that repeat across a set.
// Pure, so it can be tested and shared with the client; promote.ts is "use server"
// and can only export async functions.

import { sameCardContent } from "@/app/forge/lib/cardDiff";
import type { DesignCard } from "@/app/forge/lib/designCard";
import type { RosterGroup } from "@/app/forge/lib/releaseSelection";

/** A card's text, finished image and artwork, as its draft or as a released version. */
export type CardFace = {
  data: DesignCard;
  finishedKey: string | null;
  artKey: string | null;
  artIsPlaceholder: boolean;
  artOriginalKey: string | null;
};

type Changes = { text: boolean; image: boolean; art: boolean };

/**
 * How a draft differs from a version, field for field as forge_publish_card decides
 * whether a release mints anything (migration 127). Text uses its content rule
 * (_forge_snapshot_content, mirrored by sameCardContent). The image is the finished card
 * image, which is what a release publishes; its key is new on every upload, so a
 * re-render that looks the same still counts. Art is the rest of the artwork fields.
 */
export function draftChanges(draft: CardFace, version: CardFace): Changes {
  return {
    text: !sameCardContent(draft.data, version.data),
    image: draft.finishedKey !== version.finishedKey,
    art:
      draft.artKey !== version.artKey ||
      draft.artIsPlaceholder !== version.artIsPlaceholder ||
      draft.artOriginalKey !== version.artOriginalKey,
  };
}

export type DriftCard = Changes & {
  cardId: string;
  title: string;
  neverReleased: boolean;
};

export type ReleaseDrift = {
  /** Selected final cards whose draft differs from the version Promote freezes. */
  editedFinal: DriftCard[];
  /** Every remaining card that isn't marked final, so can't be released. */
  notFinal: DriftCard[];
};

export type DriftSource = {
  cardId: string;
  title: string;
  group: RosterGroup;
  draft: CardFace;
  /** The final version (a final card). */
  approved: CardFace | null;
  /** The version playtesters see (a card not yet final); null if it was never released. */
  published: CardFace | null;
};

export function releaseDrift(cards: DriftSource[], selectedIds: string[]): ReleaseDrift {
  const selected = new Set(selectedIds);
  const editedFinal: DriftCard[] = [];
  const notFinal: DriftCard[] = [];
  for (const c of cards) {
    if (c.group === "approved") {
      if (!selected.has(c.cardId) || !c.approved) continue;
      const changes = draftChanges(c.draft, c.approved);
      // Only the text and the finished image ship, so artwork alone isn't flagged here.
      if (changes.text || changes.image) {
        editedFinal.push({ cardId: c.cardId, title: c.title, ...changes, neverReleased: false });
      }
    } else if (c.group === "unapproved") {
      const changes = c.published
        ? draftChanges(c.draft, c.published)
        : { text: false, image: false, art: false };
      notFinal.push({ cardId: c.cardId, title: c.title, ...changes, neverReleased: !c.published });
    }
  }
  return { editedFinal, notFinal };
}

/**
 * Which cards the fix button starts with ticked. A draft nobody ever released to
 * playtesters may be unfinished, so it waits for someone to tick it; everything else
 * has been seen in playtest and starts ticked.
 */
export function defaultFixIds(drift: ReleaseDrift): string[] {
  return [...drift.editedFinal, ...drift.notFinal].filter((c) => !c.neverReleased).map((c) => c.cardId);
}

const KINDS: { label: string; test: (c: DriftCard) => boolean }[] = [
  { label: "text changed", test: (c) => c.text },
  { label: "image changed", test: (c) => c.image },
  { label: "art changed", test: (c) => c.art },
  { label: "never released", test: (c) => c.neverReleased },
  // The same test forge_publish_card uses to mint nothing, so this card is only marked final.
  { label: "unchanged", test: (c) => !c.text && !c.image && !c.art && !c.neverReleased },
];

/** One card's kinds of change, e.g. "text changed, image changed". */
export function driftTags(card: DriftCard): string {
  return KINDS.filter((k) => k.test(card)).map((k) => k.label).join(", ");
}

export function driftLine(kind: keyof ReleaseDrift, cards: DriftCard[]): string {
  const n = cards.length;
  const counts = KINDS
    .map((k) => ({ label: k.label, count: cards.filter(k.test).length }))
    .filter((k) => k.count > 0)
    .map((k) => `${k.count} ${k.label}`)
    .join(", ");
  return kind === "editedFinal"
    ? `${n} final ${n === 1 ? "card has" : "cards have"} edits that won't ship (${counts})`
    : `${n} ${n === 1 ? "card isn't" : "cards aren't"} marked final (${counts})`;
}

// Per-card issue kinds that collapse into one line when several cards share them.
// Worded to match the single-card messages in promote.ts. A kind not listed here, or an
// issue carrying a fix (a rename suggestion), always gets its own line.
const MANY: Record<string, string> = {
  no_reference: "have no scripture reference — each will need a testament override (TESTAMENT_OVERRIDES) in a follow-up code PR.",
  no_rarity: "have no rarity.",
  legality_defaulted: "have no explicit legality — they freeze as Rotation (tournament-legal).",
  no_ability: "have no special ability text.",
  no_finished_image: "have no finished card image on their approved version.",
  type_missing: "have no card type.",
  alignment_missing: "have no alignment.",
};

type Groupable = { code: string; suggestion?: string };

/** One line per issue, except kinds that repeat: those share a line with a count. */
export type IssueGroup<T> = { code: string; summary: string | null; issues: T[] };

export function groupIssues<T extends Groupable>(issues: T[]): IssueGroup<T>[] {
  const groupable = (i: T) => MANY[i.code] !== undefined && !i.suggestion;
  const counts = new Map<string, number>();
  for (const i of issues) if (groupable(i)) counts.set(i.code, (counts.get(i.code) ?? 0) + 1);

  const out: IssueGroup<T>[] = [];
  const shared = new Map<string, IssueGroup<T>>();
  for (const i of issues) {
    const n = groupable(i) ? counts.get(i.code)! : 1;
    if (n < 2) {
      out.push({ code: i.code, summary: null, issues: [i] });
      continue;
    }
    let group = shared.get(i.code);
    if (!group) {
      group = { code: i.code, summary: `${n} cards ${MANY[i.code]}`, issues: [] };
      shared.set(i.code, group);
      out.push(group);
    }
    group.issues.push(i);
  }
  return out;
}
