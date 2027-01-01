import { useCallback, useMemo } from 'react';
import type { GameCardNodeProps } from '@/app/shared/components/GameCardNode';
import type { Table } from '../lib/conditions';
import { isSpared, isWeapon, PILES, stopsPlaying, wordsFor, type Pile, type Restricting } from '../lib/restricts';
import type { TableCard } from '../lib/tableCard';

type Side = 'my' | 'opponent';
/** What keeps the player from a move: the card that does it, and what it keeps them from, in words. */
export interface Stopped { by: TableCard; from: string; verb: 'Search' | 'Play' }

const isPile = (zone: string | undefined): zone is Pile => (PILES as readonly string[]).includes(zone ?? '');

/**
 * Where the restricts of the moment (restricts.ts) stop the player at this
 * screen: the piles they can't search and the cards in hand they can't play.
 * `me` is undefined for a spectator, who sees only which cards restrict.
 *
 * The table enforces nothing: `stopped` is for a question before the move.
 */
export function useRestricts({ restricts, table, cards, me }: { restricts: readonly Restricting[]; table: Table; cards: readonly TableCard[]; me: string | undefined }) {
  const onMe = useMemo(() => restricts.filter((r) => me !== undefined && r.players.includes(me)), [restricts, me]);
  const sources = useMemo(() => new Set(restricts.map((r) => r.card.id)), [restricts]);
  /** The lone priest Glory of the Lord leaves free: everyone sees it. */
  const spared = useMemo(() => new Set(table.battle.filter((c) => restricts.some((r) => isSpared(r.stop, c, table) === 'yes')).map((c) => c.id)), [restricts, table]);
  /** What keeps each card in hand from being played, by the card's id. */
  const lockedCards = useMemo(() => {
    const locked = new Map<string, Restricting[]>();
    if (onMe.length === 0) return locked;
    for (const card of cards) {
      if (card.zone !== 'hand' || card.ownerId !== me) continue;
      const by = onMe.filter((r) => stopsPlaying(r.stop, card, table));
      if (by.length > 0) locked.set(card.id, by);
    }
    return locked;
  }, [onMe, cards, table, me]);

  /** Weapons can still go on a character in a Territory, so they have no lock. */
  const canEquip = useMemo(() => new Set(cards.filter((c) => lockedCards.has(c.id) && isWeapon(c)).map((c) => c.id)), [cards, lockedCards]);

  const locksOnPile = useCallback((side: Side, zone: string) => (isPile(zone)
    ? onMe.filter(({ stop }) => stop.do === 'search' && stop.piles.includes(zone) && (side === 'my' || !stop.ownOnly))
    : []), [onMe]);

  const searching = useCallback((side: Side, zone: string): Stopped | null => {
    const lock = locksOnPile(side, zone)[0];
    return lock ? { by: lock.card, from: wordsFor(lock.stop, zone as Pile), verb: 'Search' } : null;
  }, [locksOnPile]);
  /** Moving these cards: out of a pile is searching it, from hand onto the table is playing them. */
  const moving = useCallback((ids: readonly string[], toZone: string): Stopped | null => {
    for (const id of ids) {
      const card = cards.find((c) => c.id === id);
      if (!card) continue;
      // The top card of a deck is drawn, not searched for; the search window asks when it opens.
      const search = card.zone !== toZone && card.zone !== 'deck' ? searching(card.ownerId === me ? 'my' : 'opponent', card.zone) : null;
      if (search) return search;
      const lock = toZone === 'battle' || (['territory', 'land-of-bondage'].includes(toZone) && !isWeapon(card)) ? lockedCards.get(id)?.[0] : undefined;
      if (lock) return { by: lock.card, from: wordsFor(lock.stop), verb: 'Play' };
    }
    return null;
  }, [cards, me, searching, lockedCards]);

  /** `pointedAt`: the card under the mouse, or tapped; `pointedPile`: the pile. A lock and the card it comes from are outlined together. */
  const marksOf = (id: string, pointedAt: string | null, pointedPile: string | null): Pick<GameCardNodeProps, 'restricts' | 'locked' | 'spared' | 'restrictLink'> => {
    const by = lockedCards.get(id);
    const [side, zone] = pointedPile?.split(':') ?? [];
    return {
      restricts: sources.has(id),
      locked: by !== undefined && !canEquip.has(id),
      spared: spared.has(id),
      restrictLink: (pointedAt !== null && (!!by?.some((r) => r.card.id === pointedAt) || !!lockedCards.get(pointedAt)?.some((r) => r.card.id === id)))
        || (!!zone && locksOnPile(side as Side, zone).some((r) => r.card.id === id)),
    };
  };
  /** The lock on a pile; `linked` while the card that locks it is pointed at. */
  const pileLock = (side: Side, zone: string, pointedAt: string | null) => {
    const by = locksOnPile(side, zone);
    return by.length > 0 ? { linked: by.some((r) => r.card.id === pointedAt) } : null;
  };
  return { marksOf, pileLock, searching, moving };
}
