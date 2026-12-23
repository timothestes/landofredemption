import { isFoil } from '@/lib/cards/foil';

/**
 * The foil look on a large card preview (`.foil-sheen` in globals.css). Put it
 * straight after the card's <img>, inside a positioned box of the card's size.
 * Draws nothing for a regular card. On the board, see FoilOverlay.
 */
export function FoilSheen({ imgFile }: { imgFile: string }) {
  return isFoil(imgFile) ? <div className="foil-sheen" aria-hidden /> : null;
}
