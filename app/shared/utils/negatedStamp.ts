// The notes "Negated", "Prevented" and "Interrupted" are drawn as a stamp
// across the card instead of the note pill (GameCardNode). Which notes count,
// and how big the stamp is. Pure, so it is tested in node.

/** The stamp's word, one per note that is stamped. */
export type NoteStampWord = 'NEGATED' | 'PREVENTED' | 'INTERRUPTED';

/** What the table itself stamps on a card that a "prevent the next …" or a
 *  "negate all …" landed on. The question mark leaves it to the players. */
export type Prevention = 'PREVENTED' | 'PREVENTED?' | 'NEGATED' | 'NEGATED?';
/** While it is new, a stamp comes down on the card; on a card that cannot be
 *  prevented or negated it then falls to pieces. */
export type PreventionMotion = 'lands' | 'crumbles';

const STAMP_WORDS: readonly NoteStampWord[] = ['NEGATED', 'PREVENTED', 'INTERRUPTED'];

/** Degrees, as the viewer sees it, whichever way up the card is drawn. */
export const NEGATED_STAMP_TILT = -8;

/** The plate's middle, down the card: over the picture, clear of the name and the numbers. */
export const NEGATED_STAMP_CENTRE_Y = 0.46;

/** The plate is a little wider than the card, so the word has room. */
const PLATE_OVERHANG = 0.08;
/** A bold capital with its letter-spacing, as a fraction of the font size. */
const GLYPH_WIDTH_EM = 0.74;
/** Letter-spacing, in font sizes. */
export const NEGATED_STAMP_TRACKING_EM = 0.06;
/** Space inside the plate's border, each side, in font sizes. */
const PLATE_PAD_EM = 0.45;
/** On a card too small for the usual plate the letters stop shrinking and the plate grows. */
const MIN_FONT_PX = 8;

/** True for the note the card menus set with "Negated", however it was typed. */
export function isNegatedNote(note: string | null | undefined): boolean {
  return noteStampWord(note) === 'NEGATED';
}

/** The word to stamp across a card with this note, however it was typed; null for any other note (it keeps its pill). */
export function noteStampWord(note: string | null | undefined): NoteStampWord | null {
  // "Negated by Three Woes" lasts longer than a battle, so the server leaves it alone.
  const word = (note ?? '').trim().toUpperCase().replace(/^NEGATED BY THREE WOES$/, 'NEGATED');
  return STAMP_WORDS.find((w) => w === word) ?? null;
}

export interface NoteStampLayout {
  /** The plate's size before it is tilted, in the card's own units. */
  width: number;
  height: number;
  fontSize: number;
}

/**
 * The stamp of `word` for a card drawn `cardWidth` wide. The letters are as
 * large as fit the plate on one line: about 11px for "NEGATED" on a phone's
 * 59px card. Under 8px they stop shrinking and the plate grows past the
 * card's edges instead ("INTERRUPTED" on a phone).
 */
export function noteStampLayout(cardWidth: number, word: NoteStampWord | Prevention): NoteStampLayout {
  const usual = cardWidth * (1 + PLATE_OVERHANG * 2);
  const emsWide = word.length * GLYPH_WIDTH_EM + PLATE_PAD_EM * 2;
  const fontSize = Math.max(MIN_FONT_PX, usual / emsWide);
  return { width: Math.max(usual, fontSize * emsWide), height: fontSize * 1.7, fontSize };
}
