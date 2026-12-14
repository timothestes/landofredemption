import { compareCardsDefault } from '@/lib/cards/defaultSort';
import { EQUIP_OFFSET_RATIO } from '@/app/goldfish/utils/equipLayout';

/**
 * "Organize" layout for a player's Territory (Goldfish and online games).
 *
 * Cards go in groups: Characters, then Fortresses/Sites/Cities, then
 * Artifacts/Covenants/Curses, then everything else, then face-down cards.
 * Face-down cards keep the order they came in: sorting them by type would
 * tell the opponent what they are. Inside a face-up group the deck builder's
 * default order applies, so copies and same-brigade cards sit together.
 *
 * Cards flow left to right with a small gap, and a wider gap between groups.
 * A group that fits a fresh row but not the rest of the current one starts a
 * new row; a group longer than a row carries on in the current row and wraps,
 * so it does not leave that row short. A warrior's slot reserves
 * room up-left for its attached weapons, which are drawn from the warrior's
 * spot (see app/goldfish/utils/equipLayout.ts). If the rows are taller than
 * Territory they overlap, each row lower than the last, so every upper row
 * still shows its top strip.
 *
 * Pure: the caller supplies the zone rect and the live card size, and gets
 * back the paint order plus each card's top-left in the same virtual px.
 */

export interface ArrangeCardInput {
  id: string;
  name: string;
  type: string;
  brigade?: string;
  alignment?: string;
  strength?: string;
  toughness?: string;
  reference?: string;
  isFaceDown: boolean;
  /** Weapons attached to this card (drawn up-left of it). 0 for most cards. */
  weaponCount: number;
}

export interface ArrangeZone {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TerritoryArrangement {
  /** Paint order: rows top to bottom, left to right. */
  orderedIds: string[];
  /** Top-left of each card, virtual px. */
  positions: Record<string, { x: number; y: number }>;
}

/** Clears the zone label strip along the top of Territory. */
const TOP_PAD = 24;
const EDGE_PAD = 8;
const CARD_GAP = 6;
/** Extra space between two groups sharing a row, as a fraction of card width. */
const GROUP_GAP_RATIO = 0.4;

export function territoryGroup(type: string, isFaceDown: boolean): 0 | 1 | 2 | 3 | 4 {
  if (isFaceDown) return 4;
  const t = (type ?? '').toLowerCase();
  if (t.includes('hero') || t.includes('evil character')) return 0;
  if (t.includes('fortress') || t.includes('site') || t.includes('city')) return 1;
  if (t.includes('artifact') || t.includes('covenant') || t.includes('curse')) return 2;
  return 3;
}

export function arrangeTerritory(
  cards: ArrangeCardInput[],
  zone: ArrangeZone,
  cardWidth: number,
  cardHeight: number,
): TerritoryArrangement {
  const sorted = cards
    .map((card, index) => ({ card, index, group: territoryGroup(card.type, card.isFaceDown) }))
    .sort((a, b) =>
      a.group - b.group
      || (a.group === 4 ? 0 : compareCardsDefault(a.card, b.card))
      || a.index - b.index,
    );

  const dx = cardWidth * EQUIP_OFFSET_RATIO;
  const dy = cardHeight * EQUIP_OFFSET_RATIO;
  const slotWidth = (c: ArrangeCardInput) => cardWidth + dx * c.weaponCount;
  const left = zone.x + EDGE_PAD;
  const right = zone.x + zone.width - EDGE_PAD;
  const groupGap = Math.round(cardWidth * GROUP_GAP_RATIO);

  // Horizontal pass: assign each card a row and a slot x.
  const rows: { card: ArrangeCardInput; slotX: number }[][] = [[]];
  let rowEnd = left; // right edge of the last slot in the current row
  let i = 0;
  while (i < sorted.length) {
    const group = sorted[i].group;
    let j = i;
    while (j < sorted.length && sorted[j].group === group) j++;
    const members = sorted.slice(i, j).map(s => s.card);

    let row = rows[rows.length - 1];
    if (row.length > 0) {
      // A group that fits a fresh row but not this one starts a new row; one
      // that wraps anyway carries on here instead of leaving this row short.
      const groupWidth = members.reduce((w, c) => w + slotWidth(c), 0) + CARD_GAP * (members.length - 1);
      if (rowEnd + groupGap + groupWidth > right && left + groupWidth <= right) {
        row = [];
        rows.push(row);
      }
    }
    members.forEach((card, k) => {
      const w = slotWidth(card);
      let x = row.length === 0 ? left : rowEnd + (k === 0 ? groupGap : CARD_GAP);
      if (row.length > 0 && x + w > right) {
        row = [];
        rows.push(row);
        x = left;
      }
      row.push({ card, slotX: x });
      rowEnd = x + w;
    });
    i = j;
  }

  // Vertical pass: row tops, squeezed together if they run past the bottom.
  const extras = rows.map(row => Math.max(0, ...row.map(s => dy * s.card.weaponCount)));
  const heights = extras.map(e => cardHeight + e);
  const top = zone.y + TOP_PAD;
  const bottom = zone.y + zone.height - EDGE_PAD;
  const steps = heights.slice(0, -1).map(h => h + CARD_GAP);
  const naturalSpan = steps.reduce((a, b) => a + b, 0);
  const lastHeight = heights[heights.length - 1] ?? 0;
  const factor = naturalSpan > 0 && top + naturalSpan + lastHeight > bottom
    ? Math.max(0, (bottom - top - lastHeight) / naturalSpan)
    : 1;

  const orderedIds: string[] = [];
  const positions: TerritoryArrangement['positions'] = {};
  let rowTop = top;
  rows.forEach((row, r) => {
    for (const { card, slotX } of row) {
      orderedIds.push(card.id);
      positions[card.id] = { x: slotX + dx * card.weaponCount, y: rowTop + extras[r] };
    }
    if (r < steps.length) rowTop += steps[r] * factor;
  });

  return { orderedIds, positions };
}
