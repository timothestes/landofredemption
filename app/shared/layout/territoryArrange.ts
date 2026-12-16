import { compareCardsDefault } from '@/lib/cards/defaultSort';
import { EQUIP_OFFSET_RATIO } from '@/app/goldfish/utils/equipLayout';

/**
 * "Organize" layout for a player's Territory (Goldfish and online games),
 * after the official table diagrams (Quick Start Guide p.5, 2005 rulebook
 * p.8): characters on the left, Fortresses and the Artifact pile in a block
 * at the right edge.
 *
 * Left side, from the top: Heroes, then Evil Characters (each starts its own
 * row), then everything else (enhancements, Dominants, tokens…), which may
 * share the row before it. Cards flow left to right with a small gap, a wider
 * gap between groups; a group that fits a fresh row but not the rest of the
 * current one starts a new row, and one longer than a row carries on and
 * wraps. A card's slot reserves room for whatever is attached to it, which is
 * drawn from that card's spot (app/goldfish/utils/equipLayout.ts): a weapon
 * behind it, up-left; an Artifact in front of it, down-right.
 *
 * Right block, flush with the right edge: Fortresses, Cities and Sites along
 * the top row; the Artifact pile on the row below. Face-up Artifacts,
 * Covenants and Curses each get a spot; every face-down card goes in the pile
 * under the rightmost one, in the order it came, each peeking out sideways
 * just enough to count and hover (REG: inactive Artifacts are face down under
 * the active one). An Artifact with cards attached never tops the pile: it has
 * its own spot beside it. Face-down cards are never sorted by type, so where they
 * land tells the opponent nothing. Left rows beside the block wrap short of it.
 *
 * Inside a face-up group the deck builder's default order applies, so copies
 * and same-brigade cards sit together.
 *
 * If the rows are taller than Territory they overlap, each row lower than the
 * last, so every upper row still shows its top strip. When that strip would
 * drop below a fifth of a card (a Territory barely one card tall, as on phones
 * online), everything goes in one row overlapping sideways instead, like Land
 * of Bondage, ending with the Fortresses and then the Artifact pile.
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
  /** Cards attached to this one and drawn behind it, up-left. 0 for most cards. */
  attachedBehind: number;
  /** Cards attached to this one and drawn in front of it, down-right. */
  attachedInFront: number;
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

export type TerritorySection = 'hero' | 'evil' | 'other' | 'fort' | 'art' | 'facedown';

/** Clears the zone label strip along the top of Territory. */
const TOP_PAD = 24;
const EDGE_PAD = 8;
const CARD_GAP = 6;
/** Extra space between two groups sharing a row, as a fraction of card width. */
const GROUP_GAP_RATIO = 0.4;
/** Below this much of each card showing (fraction of card height), stacked
 *  rows give way to one row overlapping sideways. */
const MIN_ROW_STRIP_RATIO = 0.2;
/** How far each card in the Artifact pile peeks out from the one above it,
 *  as a fraction of card width: enough to count and hover, no more. */
const PILE_STEP_RATIO = 0.15;

export function territorySection(type: string, isFaceDown: boolean): TerritorySection {
  if (isFaceDown) return 'facedown';
  const t = (type ?? '').toLowerCase();
  if (t.includes('hero')) return 'hero';
  if (t.includes('evil character')) return 'evil';
  if (t.includes('fortress') || t.includes('site') || t.includes('city')) return 'fort';
  if (t.includes('artifact') || t.includes('covenant') || t.includes('curse')) return 'art';
  return 'other';
}

/** One card's place in a row: its footprint (card plus attached cards) starts at
 *  `slotX` and is `w` wide; the card itself sits `offsetX` into it, `above`
 *  below the row top, and has `below` under it. */
interface Slot {
  card: ArrangeCardInput;
  slotX: number;
  w: number;
  offsetX: number;
  above: number;
  below: number;
}

export function arrangeTerritory(
  cards: ArrangeCardInput[],
  zone: ArrangeZone,
  cardWidth: number,
  cardHeight: number,
): TerritoryArrangement {
  const indexed = cards.map((card, index) => ({ card, index, section: territorySection(card.type, card.isFaceDown) }));
  const section = (s: TerritorySection) => indexed.filter(c => c.section === s);
  const sorted = (s: TerritorySection) => section(s)
    .sort((a, b) => compareCardsDefault(a.card, b.card) || a.index - b.index)
    .map(c => c.card);

  const dx = cardWidth * EQUIP_OFFSET_RATIO;
  const dy = cardHeight * EQUIP_OFFSET_RATIO;
  const left = zone.x + EDGE_PAD;
  const right = zone.x + zone.width - EDGE_PAD;
  const groupGap = Math.round(cardWidth * GROUP_GAP_RATIO);

  const hostSlot = (card: ArrangeCardInput, x: number): Slot => ({
    card,
    slotX: x,
    w: cardWidth + dx * (card.attachedBehind + card.attachedInFront),
    offsetX: dx * card.attachedBehind,
    above: dy * card.attachedBehind,
    below: dy * card.attachedInFront,
  });
  const hasAttached = (card: ArrangeCardInput) => card.attachedBehind + card.attachedInFront > 0;

  // ---- Right block, laid out from its own left edge (0) ----
  const sideBySide = (cards: ArrangeCardInput[]): { row: Slot[]; next: number } => {
    const row: Slot[] = [];
    let next = 0;
    for (const card of cards) {
      row.push(hostSlot(card, next));
      next += row[row.length - 1].w + CARD_GAP;
    }
    return { row, next };
  };
  const fortRow = sideBySide(sorted('fort')).row;
  const arts = sorted('art');
  const plainArts = arts.filter(c => !hasAttached(c));
  const faceDown = section('facedown').map(c => c.card);
  const pile = [...faceDown, ...plainArts.slice(-1)];
  const { row: pileRow, next: pileX } = sideBySide([
    ...arts.filter(hasAttached),
    ...plainArts.slice(0, -1),
  ]);
  pile.forEach((card, i) => pileRow.push(hostSlot(card, pileX + i * cardWidth * PILE_STEP_RATIO)));
  const blockRows = [fortRow, pileRow].filter(r => r.length > 0);
  const widthOf = (row: Slot[]) => (row.length > 0 ? Math.max(...row.map(s => s.slotX + s.w)) : 0);
  const blockWidths = blockRows.map(widthOf);

  // ---- Left side ----
  const leftGroups = [
    { members: sorted('hero'), ownRow: true },
    { members: sorted('evil'), ownRow: true },
    { members: sorted('other'), ownRow: false },
  ];
  /** Flow the left groups into rows; a row beside the block ends short of it. */
  const flowLeft = (oneRow: boolean): Slot[][] => {
    const edgeFor = (r: number) => (oneRow ? Infinity : r < blockRows.length ? right - blockWidths[r] - groupGap : right);
    const rows: Slot[][] = [[]];
    let rowEnd = left; // right edge of the last footprint in the current row
    const startRow = () => { rows.push([]); rowEnd = left; };
    const skipNarrowRows = () => {
      while (rows[rows.length - 1].length === 0 && rows.length - 1 < blockRows.length && edgeFor(rows.length - 1) < left + cardWidth) {
        startRow();
      }
    };
    for (const { members, ownRow } of leftGroups) {
      if (members.length === 0) continue;
      const r = rows.length - 1;
      if (rows[r].length > 0) {
        const groupWidth = members.reduce((w, c) => w + hostSlot(c, 0).w, 0) + CARD_GAP * (members.length - 1);
        const fitsHere = rowEnd + groupGap + groupWidth <= edgeFor(r);
        const fitsFreshRow = left + groupWidth <= edgeFor(r + 1);
        if ((ownRow && !oneRow) || (!fitsHere && fitsFreshRow)) startRow();
      }
      skipNarrowRows();
      members.forEach((card, k) => {
        let row = rows[rows.length - 1];
        const w = hostSlot(card, 0).w;
        let x = row.length === 0 ? left : rowEnd + (k === 0 ? groupGap : CARD_GAP);
        if (row.length > 0 && x + w > edgeFor(rows.length - 1)) {
          startRow();
          skipNarrowRows();
          row = rows[rows.length - 1];
          x = left;
        }
        row.push(hostSlot(card, x));
        rowEnd = x + w;
      });
    }
    return rows;
  };

  /** Left rows plus the block: right-aligned beside the top rows, or (one row)
   *  appended after the cards, Fortresses first, then the pile. */
  const withBlock = (rows: Slot[][], oneRow: boolean): Slot[][] => {
    const out = rows.map(r => [...r]);
    if (oneRow) {
      const row = out[0];
      let x = row.length > 0 ? Math.max(...row.map(s => s.slotX + s.w)) + groupGap : left;
      for (const block of blockRows) {
        for (const s of block) row.push({ ...s, slotX: x + s.slotX });
        x += widthOf(block) + groupGap;
      }
      return out;
    }
    blockRows.forEach((block, r) => {
      while (out.length <= r) out.push([]);
      // A block row wider than Territory starts at the left edge; the final
      // pass squeezes it in from there.
      const x0 = Math.max(left, right - blockWidths[r]);
      for (const s of block) out[r].push({ ...s, slotX: x0 + s.slotX });
    });
    return out.filter(r => r.length > 0);
  };

  // ---- Vertical pass ----
  // Row tops, squeezed together (one factor for every step) until each row's
  // bottom is inside. A Territory barely one card tall uses its full height
  // instead of clearing the label strip.
  const stack = (rows: Slot[][]) => {
    const extras = rows.map(row => Math.max(0, ...row.map(s => s.above)));
    const below = rows.map(row => Math.max(0, ...row.map(s => s.below)));
    const heights = rows.map((_, r) => extras[r] + cardHeight + below[r]);
    let top = zone.y + TOP_PAD;
    let bottom = zone.y + zone.height - EDGE_PAD;
    if (bottom - top < Math.max(...heights)) {
      top = zone.y;
      bottom = zone.y + zone.height;
    }
    let factor = 1;
    let cum = 0;
    for (let r = 1; r < rows.length; r++) {
      cum += heights[r - 1] + CARD_GAP;
      factor = Math.min(factor, Math.max(0, (bottom - top - heights[r]) / cum));
    }
    const tops: number[] = [];
    let rowTop = top;
    rows.forEach((_, r) => {
      tops.push(rowTop);
      rowTop += (heights[r] + CARD_GAP) * factor;
    });
    // How much of each row's cards the next row leaves showing: the next
    // row's attached cards start at its top, so they cover this row's offset too.
    // A card in front starts lower than its host, so it is the first covered.
    let minStep = Infinity;
    for (let r = 0; r + 1 < rows.length; r++) {
      minStep = Math.min(minStep, tops[r + 1] - tops[r] - extras[r] - below[r]);
    }
    return { tops, extras, minStep };
  };

  let rows = withBlock(flowLeft(false), false);
  let stacked = stack(rows);
  // Stacked rows that would hide all but a sliver of each card read worse
  // than one row overlapping sideways (the Land of Bondage squeeze).
  if (stacked.minStep < cardHeight * MIN_ROW_STRIP_RATIO) {
    rows = withBlock(flowLeft(true), true);
    stacked = stack(rows);
  }

  const orderedIds: string[] = [];
  const positions: TerritoryArrangement['positions'] = {};
  rows.forEach((row, r) => {
    // Squeeze a row that runs past the right edge so its last card ends there.
    const last = row.reduce<Slot | undefined>((a, s) => (!a || s.slotX + s.w > a.slotX + a.w ? s : a), undefined);
    const span = last ? last.slotX - left : 0;
    const room = last ? right - left - last.w : 0;
    const fx = last && last.slotX + last.w > right && span > 0 ? Math.max(0, room / span) : 1;
    for (const s of row) {
      orderedIds.push(s.card.id);
      positions[s.card.id] = {
        x: left + (s.slotX - left) * fx + s.offsetX,
        y: stacked.tops[r] + stacked.extras[r],
      };
    }
  });

  return { orderedIds, positions };
}
