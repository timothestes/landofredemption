import { territorySection } from '@/app/shared/layout/territoryArrange';

/**
 * The order a lesson draws the learner's Territory in, bottom-most card first:
 * the table's own (zoneIndex), with two cards brought up.
 *
 * - The cards the step asks for go last (`asked`), so one lying over them (a
 *   phone's one overlapping row, the Artifact pile) can never hide them or
 *   take their taps.
 * - A face-up Artifact goes over the face-down ones. The pile is made that way,
 *   but one turned up in the middle of a battle would lie under the one it
 *   took over from until the Territory is tidied, after the battle.
 */
export function lessonPaintOrder<T extends { id: bigint; zoneIndex: bigint; cardType: string; isFlipped: boolean }>(
  cards: readonly T[],
  asked: ReadonlySet<string>,
): T[] {
  const pileTop = Math.max(-1, ...cards.filter((c) => c.isFlipped).map((c) => Number(c.zoneIndex)));
  const level = (c: T) =>
    territorySection(c.cardType, c.isFlipped) === 'art' ? Math.max(Number(c.zoneIndex), pileTop + 0.5) : Number(c.zoneIndex);
  const last = (c: T) => (asked.has(String(c.id)) ? 1 : 0);
  return [...cards].sort((a, b) => last(a) - last(b) || level(a) - level(b));
}
