// When a lesson tidies a Territory by itself. Pure: where the cards go is the
// table's Organize layout (app/shared/layout/territoryArrange.ts), worked out
// by the canvas, which knows the zone and card sizes. This only says whether
// that layout is due.
//
// The rule looks at the table, not at what just happened: outside a battle, a
// Territory that is not in Organize order is put in it. So a card the learner
// drops, one the opponent plays, the cards home from a battle and the ones a
// rewind puts back are all the same case, and a reload has nothing to remember.

import type { TerritoryLayout } from '@/app/play/lesson/lessonCanvasHandle';
import type { Seat, TableSnapshot } from '../lessons/types';

/** Two positions this close (a fraction of the zone) are the same place. */
const SAME_PLACE = 0.005;

export interface DueLayout {
  seat: Seat;
  layout: TerritoryLayout;
}

/** Whether a seat's Territory lies, and is painted, as `layout` says. */
export function isLaidOut(
  layout: TerritoryLayout,
  inTerritory: Map<string, Pick<TableSnapshot['cards'][number], 'posX' | 'posY' | 'zoneIndex'>>,
): boolean {
  let below = -Infinity;
  for (const id of layout.orderedIds) {
    const card = inTerritory.get(id);
    const to = layout.positions[id];
    if (!card || card.posX === null || card.posY === null) return false;
    if (Math.abs(card.posX - Number(to.posX)) > SAME_PLACE || Math.abs(card.posY - Number(to.posY)) > SAME_PLACE) return false;
    // On a phone the cards overlap, so one on the wrong side of its neighbour hides it.
    if (card.zoneIndex <= below) return false;
    below = card.zoneIndex;
  }
  return true;
}

/**
 * The Territories to lay out now, with where everything in them goes. None
 * while a battle is open: its cards are tidied once they are home. `layoutOf`
 * is the canvas's `getTerritoryLayout`, which leaves Dominants out, so one put
 * in a Territory only to be discarded never makes a layout due.
 */
export function territoriesToTidy(
  table: TableSnapshot,
  layoutOf: (seat: Seat) => TerritoryLayout | null,
): DueLayout[] {
  // The battle band is open for the whole Battle Phase, fight or no fight.
  if (table.battleState !== '' || table.phase === 'battle') return [];
  return ([0, 1] as const).flatMap((seat) => {
    const layout = layoutOf(seat);
    if (!layout) return [];
    const inTerritory = new Map(
      table.cards.filter((c) => c.zone === 'territory' && c.ownerSeat === seat).map((c) => [c.id, c]),
    );
    // A card the canvas still draws here has left: it is a moment behind the table.
    if (layout.orderedIds.some((id) => !inTerritory.has(id))) return [];
    return isLaidOut(layout, inTerritory) ? [] : [{ seat, layout }];
  });
}

/** Asks for a layout that is due and settles once it is on the table. Null: nothing to do. */
export type Tidier = (table: TableSnapshot) => Promise<void> | null;

/** While a card is in the learner's hand the table is looked at this often. */
const HELD_LOOK_MS = 50;

/**
 * The tidier the lesson runner asks before each look at the table, so the
 * cards have their places before the next line is decided. With a card held
 * (`held`) nothing moves under it: the promise only waits a moment, and the
 * runner asks again.
 */
export function makeTidier({ layoutOf, send, held }: {
  layoutOf: (seat: Seat) => TerritoryLayout | null;
  send: (due: DueLayout) => Promise<void>;
  held: () => boolean;
}): Tidier {
  let sent = '';
  return (table) => {
    const due = territoriesToTidy(table, layoutOf);
    if (due.length === 0) {
      sent = '';
      return null;
    }
    const key = JSON.stringify(due);
    // Sent, and the table is still not laid out so: the call was refused. The
    // lesson goes on with the cards as they lie.
    if (key === sent) return null;
    if (held()) return new Promise((resolve) => setTimeout(resolve, HELD_LOOK_MS));
    sent = key;
    return Promise.all(due.map(send)).then(() => undefined);
  };
}
