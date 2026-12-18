import renamed from './renamedCards.json';

/**
 * Card names corrected in our catalog, keyed by the old spelling.
 * scripts/parse-carddata.js renames the card as it reads carddata.txt, which
 * keeps Lackey's spelling (so `make update-cards` can't undo a fix). Lackey
 * decklists and rows saved before the fix still use the old spelling; lookups
 * map it to the corrected card. No catalog import, so client code can use it.
 */
export const RENAMED_CARDS: Readonly<Record<string, string>> = renamed;
