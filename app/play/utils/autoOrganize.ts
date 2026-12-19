// Auto Organize (gear menu, off by default): when an online game lays my
// Territory out by itself, and where the cards go. Pure: the canvas says where
// the cards lie and sends what this hands back.
//
// As in a lesson (app/learn/runner/territoryTidy.ts), the rule looks at the
// table, not at what just happened: a Territory that is not in Organize order
// is put in it. A card played, one that left, one dragged aside and a resized
// window are all the same case. Unlike a lesson it does not wait for a battle
// to end, and an Enhancement or Dominant played on a card stays on that card
// (arrangeAround).

import type { TerritoryLayout } from '@/app/play/lesson/lessonCanvasHandle';
import { isLaidOut } from '@/app/learn/runner/territoryTidy';
import {
  arrangeTerritory,
  type ArrangeCardInput,
  type ArrangeZone,
  type TerritoryArrangement,
} from '@/app/shared/layout/territoryArrange';
import { isEnhancement } from '@/spacetimedb/src/attachRules';

/** A card standing on its own in my Territory, and where it lies now. */
export interface LyingCard extends ArrangeCardInput {
  /** Its top-left now, in the zone's px. Null when it has no place yet. */
  x: number | null;
  y: number | null;
}

/** How much of a card must cover another for it to be lying on it: the same
 *  quarter that makes a dropped weapon attach (equipLayout.ts). */
const ON_A_CARD_RATIO = 0.25;

/**
 * The Organize layout (app/shared/layout/territoryArrange.ts) for the cards as
 * they lie, `cards` in the order they came, which is also bottom-most first.
 *
 * It differs from the button's in one thing. A face-up Enhancement or Dominant
 * lying on another card is not given a place of its own: it keeps its place on
 * that card, moves with it when the layout moves it, and is painted after
 * every card that has a place. A Territory-class Enhancement is played on a
 * character and stays there until it has done its work (REG, "Territory Class
 * Enhancement"), and both players need to see which character that is. One
 * lying on open table is laid out like any other card, so "Place in territory"
 * cards, which stay all game, get a place that later cards flow around.
 *
 * "Lying on" means over a card painted below it that has a place of its own. A
 * face-down card never rides: they all go in the pile, so the pile says nothing
 * about what is in it.
 */
export function arrangeAround(
  cards: LyingCard[],
  zone: ArrangeZone,
  cardWidth: number,
  cardHeight: number,
): TerritoryArrangement {
  const enough = cardWidth * cardHeight * ON_A_CARD_RATIO;
  const covered = (a: LyingCard, b: LyingCard) =>
    Math.max(0, Math.min(a.x!, b.x!) + cardWidth - Math.max(a.x!, b.x!)) *
    Math.max(0, Math.min(a.y!, b.y!) + cardHeight - Math.max(a.y!, b.y!));

  const placed: LyingCard[] = [];
  const riding: { card: LyingCard; on: LyingCard }[] = [];
  for (const card of cards) {
    let on: LyingCard | undefined;
    if (!card.isFaceDown && card.x !== null && card.y !== null && (isEnhancement(card.type) || /dominant/i.test(card.type))) {
      let most = enough;
      for (const under of placed) {
        if (under.x === null || under.y === null) continue;
        const area = covered(card, under);
        // On a tie, the card painted later: it is the one in view.
        if (area >= most) {
          most = area;
          on = under;
        }
      }
    }
    if (on) riding.push({ card, on });
    else placed.push(card);
  }

  const { orderedIds, positions } = arrangeTerritory(placed, zone, cardWidth, cardHeight);
  for (const { card, on } of riding) {
    const to = positions[on.id];
    orderedIds.push(card.id);
    positions[card.id] = { x: card.x! + to.x - on.x!, y: card.y! + to.y - on.y! };
  }
  return { orderedIds, positions };
}

/** A card in my Territory, as the table has it. */
export interface TerritoryCardPlace {
  id: string;
  /** Owner-local, 0 to 1. Null when the row's position is blank. */
  posX: number | null;
  posY: number | null;
  zoneIndex: number;
}

/** More layouts than this, this quickly, are being undone as fast as they land
 *  (the same seat open in a second window of another shape, which lays the
 *  cards out its own way). Nothing more is sent until the burst is over. */
const MAX_SENDS = 6;
const SEND_WINDOW_MS = 5000;

/**
 * Asked each time the table has settled: hands back the layout to send now, or
 * null. Null when the Territory is already laid out, and when it lies exactly
 * as it did at the last send: that layout is still on its way, or was refused,
 * and either way asking again changes nothing.
 */
export function makeAutoOrganizer(now: () => number = Date.now) {
  let lyingAtSend = '';
  let sentAt: number[] = [];
  return (layout: TerritoryLayout | null, cards: TerritoryCardPlace[]): TerritoryLayout | null => {
    if (!layout || isLaidOut(layout, new Map(cards.map((c) => [c.id, c])))) return null;
    const lying = JSON.stringify(cards.map((c) => [c.id, c.posX, c.posY, c.zoneIndex]));
    if (lying === lyingAtSend) return null;
    const at = now();
    sentAt = sentAt.filter((t) => at - t < SEND_WINDOW_MS);
    if (sentAt.length >= MAX_SENDS) return null;
    sentAt.push(at);
    lyingAtSend = lying;
    return layout;
  };
}
