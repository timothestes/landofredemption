import { attachesAsArtifact } from '@/spacetimedb/src/attachRules';
import type { GameCard } from '../types';

/** Fraction of the card's width/height used as the visual offset between a
 *  card and what is attached to it. A weapon sits behind its warrior, up and to
 *  the left. An Artifact sits in front of its holder, down and to the right. */
export const EQUIP_OFFSET_RATIO = 0.18;

/** Safety cap on how many weapons can be attached to a single warrior. */
export const MAX_EQUIPPED_WEAPONS_PER_WARRIOR = 1;

export function computeEquipOffset(
  cardWidth: number,
  cardHeight: number,
  weaponIndex: number = 0,
): { dx: number; dy: number } {
  // Fan weapons diagonally so each one past the first peeks out further.
  const multiplier = weaponIndex + 1;
  return {
    dx: -cardWidth * EQUIP_OFFSET_RATIO * multiplier,
    dy: -cardHeight * EQUIP_OFFSET_RATIO * multiplier,
  };
}

export function getAttachedWeapons(
  warrior: Pick<GameCard, 'instanceId'>,
  zoneCards: GameCard[],
): GameCard[] {
  return zoneCards.filter((c) => c.equippedTo === warrior.instanceId);
}

/** How to read the attach link off a card: Goldfish cards and online rows
 *  store it differently. */
export interface AttachLink<T> {
  id: (card: T) => string;
  host: (card: T) => string | undefined;
  /** `card` is drawn in front of the card it is attached to, not behind it. */
  inFront: (card: T, host: T) => boolean;
}

export const GAME_CARD_LINK: AttachLink<GameCard> = {
  id: (c) => c.instanceId,
  host: (c) => c.equippedTo,
  inFront: (c, host) => attachesAsArtifact({ cardName: c.cardName, cardType: c.type }, { cardType: host.type }),
};

/** Everything attached to `hostId`, nearest first, including what is attached
 *  to those cards in turn (Covenants on a Book of the Covenant on a temple). */
export function attachedChain<T>(hostId: string, cards: readonly T[], link: AttachLink<T>): T[] {
  const seen = new Set([hostId]);
  const chain: T[] = [];
  const visit = (id: string) => {
    for (const c of cards) {
      if (link.host(c) !== id || seen.has(link.id(c))) continue;
      seen.add(link.id(c));
      chain.push(c);
      visit(link.id(c));
    }
  };
  visit(hostId);
  return chain;
}

/** A card and everything attached to it, each list nearest first. */
export interface Fan<T> {
  host: T;
  behind: T[];
  inFront: T[];
}

export function fanOf<T>(host: T, cards: readonly T[], link: AttachLink<T>): Fan<T> {
  const fan: Fan<T> = { host, behind: [], inFront: [] };
  const byId = new Map(cards.map((c) => [link.id(c), c]));
  for (const c of attachedChain(link.id(host), cards, link)) {
    const on = byId.get(link.host(c)!) ?? host;
    (link.inFront(c, on) ? fan.inFront : fan.behind).push(c);
  }
  return fan;
}

/** A fan's cards in paint order, bottom to top. */
export function fanPaintOrder<T>({ host, behind, inFront }: Fan<T>): T[] {
  return [...[...behind].reverse(), host, ...inFront];
}

/** Where each attached card goes, from the host's top-left. `seam` is the
 *  top-left corner where the card meets the one it overlaps, for the unlink
 *  button. `room` is the space between the host and the right and bottom edges
 *  of its zone: a card in front stops at an edge, as long as it still clears the
 *  host the other way. `top`, if given, is the space above the host: a card
 *  behind stops there, so that its top edge is never cut off. */
export function placeFan<T>(
  { behind, inFront }: Pick<Fan<T>, 'behind' | 'inFront'>,
  cardWidth: number,
  cardHeight: number,
  room: { right: number; bottom: number; top?: number },
): { card: T; dx: number; dy: number; seamDx: number; seamDy: number }[] {
  const highest = -Math.max(0, room.top ?? Infinity);
  const behindAt = (i: number) => {
    if (i < 0) return { dx: 0, dy: 0 };
    const { dx, dy } = computeEquipOffset(cardWidth, cardHeight, i);
    return { dx, dy: Math.max(dy, highest) };
  };
  return [
    ...behind.map((card, i) => {
      const next = behindAt(i - 1);
      return { card, ...behindAt(i), seamDx: next.dx, seamDy: next.dy };
    }),
    ...inFront.map((card, i) => {
      const back = computeEquipOffset(cardWidth, cardHeight, i);
      const dy = Math.min(-back.dy, Math.max(0, room.bottom));
      const dx = dy < -back.dy ? -back.dx : Math.min(-back.dx, Math.max(0, room.right));
      return { card, dx, dy, seamDx: dx, seamDy: dy };
    }),
  ];
}

/** Splits a zone's cards into the ones that stand on their own and, for each
 *  with something attached, its fan. Every card lands in exactly one place: a
 *  card whose host isn't in this zone stands on its own instead of vanishing. */
export function groupAttached<T>(
  cards: readonly T[],
  link: AttachLink<T>,
): { hosts: T[]; attached: Map<string, Fan<T>> } {
  const ids = new Set(cards.map(link.id));
  const hosts = cards.filter((c) => {
    const host = link.host(c);
    return host === undefined || !ids.has(host);
  });
  const attached = new Map<string, Fan<T>>();
  for (const c of hosts) {
    const fan = fanOf(c, cards, link);
    if (fan.behind.length + fan.inFront.length > 0) attached.set(link.id(c), fan);
  }
  return { hosts, attached };
}

/** The part of a Konva node that paint order needs. */
interface PaintNode {
  getParent(): unknown;
  zIndex(index?: number): unknown;
}

/** Puts every fan's nodes back in paint order. A drag reorders nodes without
 *  React knowing, so a card attached after one can be inserted on the wrong side
 *  of its host. Run after react-konva has committed. */
export function restackFans<T>(
  attached: Map<string, Fan<T>>,
  link: AttachLink<T>,
  nodes: ReadonlyMap<string, PaintNode>,
): void {
  /** Walks away from the host, moving any node that is on the wrong side. */
  const walk = (host: T, cards: T[], wrong: (index: number, next: number) => boolean) => {
    let next = nodes.get(link.id(host));
    for (const card of cards) {
      const node = nodes.get(link.id(card));
      if (!node) continue;
      if (next && node.getParent() === next.getParent()) {
        const nextIndex = next.zIndex() as number;
        if (wrong(node.zIndex() as number, nextIndex)) node.zIndex(nextIndex);
      }
      next = node;
    }
  };
  for (const { host, behind, inFront } of attached.values()) {
    walk(host, behind, (index, next) => index > next);
    walk(host, inFront, (index, next) => index < next);
  }
}

/** Minimum fraction of a card's area that must overlap for a drop to count
 *  as "on" a warrior. 25% matches human intuition: if the dropped card looks
 *  obviously on the warrior, it attaches. */
const EQUIP_HIT_OVERLAP_RATIO = 0.25;

/** Return the first card in `candidates` whose rect overlaps the dropped card's
 *  rect by at least `EQUIP_HIT_OVERLAP_RATIO` of a card area. The dropped card
 *  is assumed to be centered on (dropX, dropY) with the same width/height as
 *  the candidates. Skips `skipInstanceId` and candidates without posX/posY. */
export function hitTestWarrior(
  dropX: number,
  dropY: number,
  cardWidth: number,
  cardHeight: number,
  candidates: GameCard[],
  skipInstanceId: string,
): GameCard | null {
  const threshold = cardWidth * cardHeight * EQUIP_HIT_OVERLAP_RATIO;
  const wL = dropX - cardWidth / 2;
  const wR = dropX + cardWidth / 2;
  const wT = dropY - cardHeight / 2;
  const wB = dropY + cardHeight / 2;
  for (const c of candidates) {
    if (c.instanceId === skipInstanceId) continue;
    if (c.posX === undefined || c.posY === undefined) continue;
    const hL = c.posX;
    const hR = c.posX + cardWidth;
    const hT = c.posY;
    const hB = c.posY + cardHeight;
    const overlapW = Math.max(0, Math.min(wR, hR) - Math.max(wL, hL));
    const overlapH = Math.max(0, Math.min(wB, hB) - Math.max(wT, hT));
    if (overlapW * overlapH >= threshold) return c;
  }
  return null;
}
