// Auto Organize (gear menu, off by default): when an online game lays my
// Territory out by itself. Pure: the canvas works out the Organize layout
// (app/shared/layout/territoryArrange.ts) and sends what this hands back.
//
// As in a lesson (app/learn/runner/territoryTidy.ts), the rule looks at the
// table, not at what just happened: a Territory that is not in Organize order
// is put in it. A card played, one that left, one dragged aside and a resized
// window are all the same case. Unlike a lesson it does not wait for a battle
// to end, and it leaves loose Enhancements and Dominants alone (staysWherePut).

import type { TerritoryLayout } from '@/app/play/lesson/lessonCanvasHandle';
import { isLaidOut } from '@/app/learn/runner/territoryTidy';
import { territorySection } from '@/app/shared/layout/territoryArrange';
import { isEnhancement } from '@/spacetimedb/src/attachRules';

/**
 * Whether Auto Organize leaves a card lying where it was put: a face-up
 * Enhancement or Dominant standing on its own. Those are in Territory only
 * until they have done their work, and where one lies says something: a
 * Territory-class Enhancement is played on a character, and both players need
 * to see which until it resolves. The Organize button still gathers them. A
 * face-down one goes in the pile with every other face-down card, so the pile
 * tells the opponent nothing about what is in it.
 */
export function staysWherePut(card: { type: string; isFaceDown: boolean }): boolean {
  return (
    territorySection(card.type, card.isFaceDown) === 'other' &&
    (isEnhancement(card.type) || /dominant/i.test(card.type))
  );
}

/** A card in my Territory, as the table has it. */
export interface TerritoryCardPlace {
  id: string;
  /** Owner-local, 0 to 1. Null when the row's position is blank. */
  posX: number | null;
  posY: number | null;
  zoneIndex: number;
}

/** One layout sent this often, this quickly, is being undone as fast as it
 *  lands (the same seat open in a second window of another shape, which lays
 *  the cards out its own way). It is left alone until the layout changes. */
const MAX_REPEATS = 3;
const REPEAT_WINDOW_MS = 5000;

/**
 * Asked each time the table has settled: hands back the layout to send now, or
 * null. Null when the Territory is already laid out, and when it lies exactly
 * as it did at the last send: that layout is still on its way, or was refused,
 * and either way asking again changes nothing.
 */
export function makeAutoOrganizer(now: () => number = Date.now) {
  let lyingAtSend = '';
  let sentKey = '';
  let sentAt: number[] = [];
  return (layout: TerritoryLayout | null, cards: TerritoryCardPlace[]): TerritoryLayout | null => {
    if (!layout || isLaidOut(layout, new Map(cards.map((c) => [c.id, c])))) return null;
    const lying = JSON.stringify(cards.map((c) => [c.id, c.posX, c.posY, c.zoneIndex]));
    if (lying === lyingAtSend) return null;
    const key = JSON.stringify(layout);
    if (key !== sentKey) {
      sentKey = key;
      sentAt = [];
    }
    const at = now();
    sentAt = sentAt.filter((t) => at - t < REPEAT_WINDOW_MS);
    if (sentAt.length >= MAX_REPEATS) return null;
    sentAt.push(at);
    lyingAtSend = lying;
    return layout;
  };
}
