import { isFoil } from '@/lib/cards/foil';

/**
 * Ids of the foils showing their face in a territory for the first time, which
 * are added to `seen`. A foil placed face down counts once it is turned up.
 */
export function takeNewFoils(
  territoryCards: ReadonlyArray<{ id: bigint | string; cardImgFile: string; isFlipped: boolean }>,
  seen: Set<string>,
): string[] {
  const fresh = territoryCards
    .filter((c) => !c.isFlipped && isFoil(c.cardImgFile) && !seen.has(String(c.id)))
    .map((c) => String(c.id));
  fresh.forEach((id) => seen.add(id));
  return fresh;
}
