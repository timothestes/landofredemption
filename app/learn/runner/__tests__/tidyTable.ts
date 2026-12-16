// Test helper: the play table's part in tidying a Territory (territoryTidy.ts),
// on the in-memory table model. The layout is Organize's own, at the size a
// Territory has in a lesson on each screen.

import { groupAttached, type AttachLink } from '@/app/goldfish/utils/equipLayout';
import { toDbPos } from '@/app/play/utils/coordinateTransforms';
import type { TerritoryLayout } from '@/app/play/lesson/lessonCanvasHandle';
import { arrangeTerritory } from '@/app/shared/layout/territoryArrange';
import { attachesAsArtifact } from '@/spacetimedb/src/attachRules';
import type { Seat } from '../../lessons/types';
import type { ModelCard, TableModel } from '../tableModel';
import { makeTidier, type Tidier } from '../territoryTidy';

export type Screen = 'desktop' | 'phone';

/** Read off the play table in a lesson, in its own units: a 1440x900 window, and an 844x390 phone held sideways. */
const SIZES: Record<Screen, { width: number; height: number; cardWidth: number; cardHeight: number }> = {
  desktop: { width: 1185, height: 300, cardWidth: 78, cardHeight: 109 },
  phone: { width: 2091, height: 236, cardWidth: 164, cardHeight: 230 },
};

const LINK: AttachLink<ModelCard> = {
  id: (c) => c.id,
  host: (c) => c.attachedTo || undefined,
  inFront: (c, host) => attachesAsArtifact({ cardName: c.def.name, cardType: c.def.type }, { cardType: host.def.type }),
};

const territoryOf = (model: TableModel, seat: Seat) =>
  model.cards().filter((c) => c.zone === 'territory' && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex);

/** The canvas's `getTerritoryLayout`, for the model. */
export function layoutOn(model: TableModel, screen: Screen = 'desktop') {
  const { cardWidth, cardHeight, ...size } = SIZES[screen];
  const zone = { x: 0, y: 0, label: '', ...size };
  return (seat: Seat): TerritoryLayout | null => {
    const cards = territoryOf(model, seat).filter((c) => c.def.type !== 'Dominant');
    if (cards.length === 0) return null;
    const { hosts, attached } = groupAttached(cards, LINK);
    const { orderedIds, positions } = arrangeTerritory(
      hosts.map((c) => ({
        ...c.def,
        id: c.id,
        isFaceDown: c.isFlipped,
        attachedBehind: attached.get(c.id)?.behind.length ?? 0,
        attachedInFront: attached.get(c.id)?.inFront.length ?? 0,
      })),
      zone, cardWidth, cardHeight,
    );
    return {
      orderedIds,
      positions: Object.fromEntries(orderedIds.map((id) => {
        const { x, y } = toDbPos(positions[id].x, positions[id].y, zone, 'my', { cardWidth, cardHeight });
        return [id, { posX: String(x), posY: String(y) }];
      })),
    };
  };
}

/** The tidier LessonLayer makes, with nothing held. */
export function tidierOn(model: TableModel, screen: Screen = 'desktop'): Tidier {
  return makeTidier({
    layoutOf: layoutOn(model, screen),
    send: ({ layout }) => model.layOutTerritory(layout.orderedIds, layout.positions),
    held: () => false,
  });
}

/**
 * How much of each card in a seat's Territory shows, 0 to 1, left to right and
 * top to bottom as it is painted. `onTop`: cards drawn over the rest (the ones
 * a step asks the learner for). Attached cards are drawn from their host's
 * spot and are not looked at.
 */
export function showing(model: TableModel, seat: Seat, screen: Screen, onTop: ReadonlySet<string> = new Set()): Map<ModelCard, number> {
  const { width, height, cardWidth, cardHeight } = SIZES[screen];
  const top = (c: ModelCard) => (onTop.has(c.id) ? 1 : 0);
  const painted = territoryOf(model, seat)
    .filter((c) => c.attachedTo === '')
    .sort((a, b) => top(a) - top(b))
    .map((c) => ({ c, x: parseFloat(c.posX) * width, y: parseFloat(c.posY) * height }));
  const GRID = 20;
  return new Map(painted.map(({ c, x, y }, i) => {
    let seen = 0;
    for (let a = 0.5; a < GRID; a++) {
      for (let b = 0.5; b < GRID; b++) {
        const px = x + (cardWidth * a) / GRID;
        const py = y + (cardHeight * b) / GRID;
        if (!painted.slice(i + 1).some((o) => px >= o.x && px <= o.x + cardWidth && py >= o.y && py <= o.y + cardHeight)) seen++;
      }
    }
    return [c, seen / (GRID * GRID)];
  }));
}
