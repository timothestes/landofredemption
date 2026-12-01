// What the promote preflight warns about before anything freezes: cards whose current
// draft is not what Promote would ship, and per-card issues that repeat across a set.
// Pure, so it can be tested and shared with the client; promote.ts is "use server"
// and can only export async functions.

import { sameCardContent } from "@/app/forge/lib/cardDiff";
import type { DesignCard } from "@/app/forge/lib/designCard";
import type { RosterGroup } from "@/app/forge/lib/releaseSelection";

/** A card's text and finished image, as its draft or as a released version. */
export type CardFace = { data: DesignCard; finishedKey: string | null };

/**
 * How a draft differs from a version. Text uses the content rule forge_publish_card uses
 * (_forge_snapshot_content, migration 127, mirrored by sameCardContent). The image is the
 * finished card image, which is what a release publishes. Its key is new on every upload,
 * so a re-render that looks the same still counts as changed.
 */
export function draftChanges(draft: CardFace, version: CardFace): { text: boolean; image: boolean } {
  return {
    text: !sameCardContent(draft.data, version.data),
    image: draft.finishedKey !== version.finishedKey,
  };
}

export type DriftCard = {
  cardId: string;
  title: string;
  text: boolean;
  image: boolean;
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
      if (changes.text || changes.image) {
        editedFinal.push({ cardId: c.cardId, title: c.title, ...changes, neverReleased: false });
      }
    } else if (c.group === "unapproved") {
      const changes = c.published ? draftChanges(c.draft, c.published) : { text: false, image: false };
      notFinal.push({ cardId: c.cardId, title: c.title, ...changes, neverReleased: !c.published });
    }
  }
  return { editedFinal, notFinal };
}

const BUCKETS: { label: string; test: (c: DriftCard) => boolean }[] = [
  { label: "text changed", test: (c) => c.text },
  { label: "image changed", test: (c) => c.image },
  { label: "never released", test: (c) => c.neverReleased },
  { label: "unchanged", test: (c) => !c.text && !c.image && !c.neverReleased },
];

/** Card titles by kind of change, for the expandable list. Empty kinds are left out. */
export function driftBuckets(cards: DriftCard[]): { label: string; titles: string[] }[] {
  return BUCKETS
    .map((b) => ({ label: b.label, titles: cards.filter(b.test).map((c) => c.title) }))
    .filter((b) => b.titles.length > 0);
}

export function driftLine(kind: keyof ReleaseDrift, cards: DriftCard[]): string {
  const n = cards.length;
  const counts = driftBuckets(cards).map((b) => `${b.titles.length} ${b.label}`).join(", ");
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
