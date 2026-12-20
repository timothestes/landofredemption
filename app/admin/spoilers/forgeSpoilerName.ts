// Pure helpers for spoiling Forge cards: the name a card shows on /spoilers and the
// order its printed number sorts in. No server imports, so tests and the client can use it.

const VERSE_RE = /\d+:\d+/;
const NUMBER_RE = /^\d+$/;

/**
 * The card's name for the spoilers page. Forge titles carry a trailing bracket that keeps
 * catalog names unique ("Resurrection of Martyrs [EoT]", "Alpha and Omega [148]",
 * 'Lost Soul "Again" [Revelation 10:11]'). That bracket isn't printed on the card, so it
 * goes, except for the words that tell two printings apart: "The Depraved [Gray - EoT]"
 * keeps "[Gray]", "Vultures [3 Birds]" stays as it is.
 *
 * Inside the bracket, parts split on " - " are dropped when they are a set code
 * (`setCodes`, compared without case), a bare number, or a verse reference.
 */
export function spoilerCardName(title: string, setCodes: readonly string[]): string {
  const trimmed = title.trim();
  const match = trimmed.match(/^(.*?)\s*\[([^\]]*)\]$/);
  if (!match) return trimmed;
  const [, base, inner] = match;
  const codes = new Set(setCodes.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const kept = inner
    .split(" - ")
    .map((part) => part.trim())
    .filter((part) => part && !codes.has(part.toLowerCase()) && !NUMBER_RE.test(part) && !VERSE_RE.test(part));
  return kept.length > 0 ? `${base} [${kept.join(" - ")}]` : base;
}

/**
 * Sort position for a printed number: "1".."999" sort as themselves, the Legacy reprints
 * "L1".."L9" after every numbered card, anything else (blank, "P3") has no position.
 */
export function printedNumberOrder(number: string | null | undefined): number | null {
  const n = (number ?? "").trim();
  if (NUMBER_RE.test(n)) return parseInt(n, 10);
  const legacy = n.match(/^L(\d+)$/i);
  if (legacy) return 1000 + parseInt(legacy[1], 10);
  return null;
}
