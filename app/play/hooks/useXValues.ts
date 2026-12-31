import { useMemo } from 'react';
import type { CardInstance } from '@/lib/spacetimedb/module_bindings/types';
import type { ForgeResolverMap } from '../utils/forgeResolver';
import { tableCardOf } from '../utils/tableCardOf';
import { asPlayed } from '../lib/conditions';
import type { TableCard } from '../lib/tableCard';
import { valueOfX } from '../lib/xValue';

type Zones = Record<string, CardInstance[]>;
const NONE: ReadonlyMap<string, number> = new Map();
const IN_PLAY = ['battle', 'territory', 'land-of-bondage'];

/** The X of every face-up card in play whose X can be counted, by card id. */
export function useXValues({ active, mine, theirs, attackerId, sharedSouls, revealedOwners, forgeResolver }: {
  active: boolean;
  mine: Zones;
  theirs: Zones;
  attackerId: bigint | undefined;
  /** Paragon: the Lost Souls belong to nobody, so an X that counts them is left out. */
  sharedSouls: boolean;
  /** The players whose whole hand is being shown, by id, with commas. */
  revealedOwners: string;
  forgeResolver?: ForgeResolverMap | null;
}): ReadonlyMap<string, number> {
  return useMemo(() => {
    if (!active) return NONE;
    const cards = [mine, theirs].flatMap((zones) => Object.values(zones).flat()).map((row) => tableCardOf(row, forgeResolver));
    // The meek side has no X.
    const withX = cards.filter((c) => IN_PLAY.includes(c.zone) && !c.faceDown && !c.isMeek && /\bX\s*=/i.test(c.identifier)
      && !(sharedSouls && /\b(lost souls?|LS)\b/i.test(c.identifier)));
    if (withX.length === 0) return NONE;

    const inBattle = cards.filter((c) => c.zone === 'battle');
    const battle = inBattle.map((c): TableCard => (c.faceDown
      ? { ...c, hidden: true }
      : asPlayed(c, c.ownerId === String(attackerId), inBattle.filter((o) => o.ownerId === c.ownerId))));
    const table = { battle, others: cards.filter((c) => c.zone !== 'battle'),
      revealed: cards.filter((c) => c.zone === 'hand' && revealedOwners.split(',').includes(c.ownerId)) };
    const values = new Map<string, number>();
    for (const card of withX) {
      const x = valueOfX(card, table);
      if (x !== null) values.set(card.id, x);
    }
    return values;
  }, [active, mine, theirs, attackerId, sharedSouls, revealedOwners, forgeResolver]);
}
