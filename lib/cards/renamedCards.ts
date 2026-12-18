/**
 * Card names corrected in our catalog, keyed by the old spelling. Lackey's
 * frozen card data (so every decklist copied out of Lackey) and rows saved
 * before the fix still use the old one; lookups map it to the corrected card.
 * No imports, so client code can use it without pulling in the catalog.
 */
export const RENAMED_CARDS: Readonly<Record<string, string>> = {
  'Nehemiah, the Viligant (Promo)': 'Nehemiah, the Vigilant (Promo)',
};
