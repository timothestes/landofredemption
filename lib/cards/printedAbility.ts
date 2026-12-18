import type { CardData } from '@/lib/cards/lookup';
import printed from './printedAbilities.json';

// name|set → the ability text printed on the card, for printings whose catalog
// text now carries Errata List wording (REL 1.1.0, applied as catalog overrides
// in December 2026). A photo shows the printed card, so the scanner compares
// against what is printed; cardIdentity.ts groups printings by either text, so
// errata never splits a card from its reprints. Add a printing here when its
// errata lands in the catalog; its card image is unchanged.
const PRINTED: Readonly<Record<string, string>> = printed;

/** The ability text printed on `card`: its catalog text unless errata replaced it. */
export function printedAbility(card: Pick<CardData, 'name' | 'set' | 'specialAbility'>): string {
  return PRINTED[`${card.name}|${card.set}`] ?? card.specialAbility;
}
