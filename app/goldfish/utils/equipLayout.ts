import type { GameCard } from '../types';

/** Fraction of the card's width/height used as the visual offset between a
 *  warrior and its attached weapon. Weapon sits up-and-left of the warrior. */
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
}

export const GAME_CARD_LINK: AttachLink<GameCard> = {
  id: (c) => c.instanceId,
  host: (c) => c.equippedTo,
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

/** Splits a zone's cards into the ones that stand on their own and, for each,
 *  the fan attached behind it. Every card lands in exactly one place: a card
 *  whose host isn't in this zone stands on its own instead of vanishing. */
export function groupAttached<T>(
  cards: readonly T[],
  link: AttachLink<T>,
): { hosts: T[]; attached: Map<string, T[]> } {
  const ids = new Set(cards.map(link.id));
  const hosts = cards.filter((c) => {
    const host = link.host(c);
    return host === undefined || !ids.has(host);
  });
  const attached = new Map<string, T[]>();
  for (const c of hosts) {
    const chain = attachedChain(link.id(c), cards, link);
    if (chain.length > 0) attached.set(link.id(c), chain);
  }
  return { hosts, attached };
}

/** The part of a Konva node that paint order needs. */
interface PaintNode {
  getParent(): unknown;
  zIndex(index?: number): unknown;
}

/** Puts every attached card's node back under the card in front of it. A drag
 *  reorders nodes without React knowing, so a card attached after one can be
 *  inserted above its host. Run after react-konva has committed. */
export function tuckBehindHosts<T>(
  attached: Map<string, T[]>,
  link: AttachLink<T>,
  nodes: ReadonlyMap<string, PaintNode>,
): void {
  for (const [hostId, chain] of attached) {
    let front = nodes.get(hostId);
    for (const card of chain) {
      const node = nodes.get(link.id(card));
      if (!node) continue;
      if (front && node.getParent() === front.getParent()) {
        const frontIndex = front.zIndex() as number;
        if ((node.zIndex() as number) > frontIndex) node.zIndex(frontIndex);
      }
      front = node;
    }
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
