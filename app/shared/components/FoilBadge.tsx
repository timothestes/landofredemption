import { isFoil } from '@/lib/cards/foil';

/**
 * The "FOIL" badge on a card (`.foil-badge` in globals.css). Put it straight after
 * the card's <img>, inside a positioned box of the card's size. Draws nothing for a
 * regular card. The foil look itself is in the picture getCardImageUrl returns.
 */
export function FoilBadge({ imgFile }: { imgFile: string }) {
  return isFoil(imgFile) ? <div className="foil-badge" aria-hidden /> : null;
}
