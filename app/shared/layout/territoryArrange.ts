import { EQUIP_OFFSET_RATIO } from '@/app/goldfish/utils/equipLayout';

/**
 * "Organize" layout for a player's Territory (Goldfish and online games),
 * after the official table diagrams (Quick Start Guide p.5, 2005 rulebook
 * p.8): characters on the left, Fortresses and the Artifact pile in a block
 * at the right edge.
 *
 * The block has fixed spots, so pressing Organize again after more cards come
 * in never moves it: the Fortresses, Cities and Sites along the top from the
 * top-right corner (the first one played keeps the corner, later ones go to
 * its left), then the Dominants to their left in the order played (a "Place in
 * territory" Dominant stays all game, so characters coming and going never
 * move it), and the Artifact pile flush right on the row below, in the same
 * spot whether there is a Fortress or not. Face-up Artifacts, Covenants and
 * Curses each get a spot: the newest one without cards on it tops the pile,
 * the others go to its left in the order played (so does a face-down card
 * still holding something). Every other face-down card goes in the pile under
 * the top, in the order it came, each peeking out sideways just
 * enough to count and hover (REG: inactive Artifacts are face down under the
 * active one); with no face-up Artifact the newest face-down card is the top.
 * Face-down cards are never sorted by type, so where they land tells the
 * opponent nothing. The block is a column at most half of Territory wide; a
 * row wider than that overlaps toward the corner, which stays put. Whether it
 * takes two rows or one (pile in the corner, Fortresses then Dominants to its left) depends
 * on Territory's height alone, never on how many characters there are.
 *
 * Left of the block, from the top: Heroes, then Evil Characters (each starts
 * its own row), then everything else (Enhancements, Lost Souls…), which may
 * share the row before it. Heroes go along the top and Evil Characters along
 * the bottom: room to spare goes above the Evil Character row, so with no
 * Heroes it still sits on the bottom edge. Inside each, cards keep the order they came in, so
 * a new card goes at the end of its row and nothing already there moves.
 * Tokens with the same name share one pile at the first one's place, laid like
 * the Artifact pile; a token with a card attached keeps its own spot. Cards
 * flow left to right with a small gap, a wider gap between groups; a group
 * that fits a fresh row but not the rest of the current one starts a new row,
 * and one longer than a row carries on and wraps. A card's slot reserves room
 * for whatever is attached to it, which is drawn from that card's spot
 * (app/goldfish/utils/equipLayout.ts): a weapon behind it, up-left; an
 * Artifact in front of it, down-right.
 *
 * If the rows are taller than Territory they overlap, each row lower than the
 * last, so every upper row still shows its top strip. When that strip would
 * drop below a fifth of a card (a Territory barely one card tall, as on phones
 * online), the characters go in one row overlapping sideways instead, like
 * Land of Bondage.
 *
 * The paint order keeps every section in the order it came, so laying out a
 * laid-out Territory changes nothing (the lesson auto-tidy relies on that).
 *
 * Pure: the caller supplies the cards in the order they came (online,
 * zoneIndex), the zone rect and the live card size, and gets back the paint
 * order plus each card's top-left in the same virtual px.
 */

export interface ArrangeCardInput {
  id: string;
  name: string;
  type: string;
  isFaceDown: boolean;
  /** Tokens with the same name share one pile. */
  isToken?: boolean;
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
  /** Paint order: rows top to bottom, left to right, then the block. */
  orderedIds: string[];
  /** Top-left of each card, virtual px. */
  positions: Record<string, { x: number; y: number }>;
}

export type TerritorySection = 'hero' | 'evil' | 'other' | 'fort' | 'art' | 'dominant' | 'facedown';

/** Clears the zone label strip along the top of Territory. */
const TOP_PAD = 24;
const EDGE_PAD = 8;
const CARD_GAP = 6;
/** Extra space between two groups sharing a row, as a fraction of card width. */
const GROUP_GAP_RATIO = 0.4;
/** Below this much of each card showing (fraction of card height), stacked
 *  rows give way to one row overlapping sideways. */
const MIN_ROW_STRIP_RATIO = 0.2;
/** How far each card in a pile (Artifacts, tokens) peeks out from the one
 *  above it, as a fraction of card width: enough to count and hover, no more. */
const PILE_STEP_RATIO = 0.15;
/** The Fortress / Artifact block's widest, as a fraction of Territory. */
const MAX_BLOCK_RATIO = 0.5;

export function territorySection(type: string, isFaceDown: boolean): TerritorySection {
  if (isFaceDown) return 'facedown';
  const t = (type ?? '').toLowerCase();
  if (t.includes('hero')) return 'hero';
  if (t.includes('evil character')) return 'evil';
  if (t.includes('fortress') || t.includes('site') || t.includes('city')) return 'fort';
  if (t.includes('artifact') || t.includes('covenant') || t.includes('curse')) return 'art';
  if (t.includes('dominant')) return 'dominant';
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

/** What takes one place in a row: a card, or a pile of cards. */
interface Unit {
  w: number;
  place: (x: number) => Slot[];
}

export function arrangeTerritory(
  cards: ArrangeCardInput[],
  zone: ArrangeZone,
  cardWidth: number,
  cardHeight: number,
): TerritoryArrangement {
  const section = (s: TerritorySection) => cards.filter(c => territorySection(c.type, c.isFaceDown) === s);

  const dx = cardWidth * EQUIP_OFFSET_RATIO;
  const dy = cardHeight * EQUIP_OFFSET_RATIO;
  const left = zone.x + EDGE_PAD;
  const right = zone.x + zone.width - EDGE_PAD;
  const groupGap = Math.round(cardWidth * GROUP_GAP_RATIO);
  const pileStep = cardWidth * PILE_STEP_RATIO;

  const hostSlot = (card: ArrangeCardInput, x: number): Slot => ({
    card,
    slotX: x,
    w: cardWidth + dx * (card.attachedBehind + card.attachedInFront),
    offsetX: dx * card.attachedBehind,
    above: dy * card.attachedBehind,
    below: dy * card.attachedInFront,
  });
  const hasAttached = (card: ArrangeCardInput) => card.attachedBehind + card.attachedInFront > 0;
  const single = (card: ArrangeCardInput): Unit => ({ w: hostSlot(card, 0).w, place: x => [hostSlot(card, x)] });
  /** Each card peeks out to the left of the next; the last is on top. */
  const pile = (members: ArrangeCardInput[]): Unit => ({
    w: cardWidth + pileStep * (members.length - 1),
    place: x => members.map((card, i) => hostSlot(card, x + i * pileStep)),
  });

  /** Top and bottom of the band rows go in: below the label strip, unless a
   *  row this tall only fits in Territory's full height. */
  const band = (tallest: number) => {
    const top = zone.y + TOP_PAD;
    const bottom = zone.y + zone.height - EDGE_PAD;
    return bottom - top < tallest ? { top: zone.y, bottom: zone.y + zone.height } : { top, bottom };
  };
  const above = (row: Slot[]) => Math.max(0, ...row.map(s => s.above));
  const below = (row: Slot[]) => Math.max(0, ...row.map(s => s.below));
  const heightOf = (row: Slot[]) => above(row) + cardHeight + below(row);

  // ---- Right block ----
  const arts = section('art');
  const plainArts = arts.filter(c => !hasAttached(c));
  const pileTop = plainArts[plainArts.length - 1];
  const faceDown = section('facedown');
  // A face-down card still holding something (a flipped warrior keeps its
  // weapon) needs its footprint, so it sits beside the pile, not in it.
  const besidePile = [...arts.filter(c => c !== pileTop), ...faceDown.filter(hasAttached)].map(single);
  const pileCards = [...faceDown.filter(c => !hasAttached(c)), ...(pileTop ? [pileTop] : [])];
  const pileUnits = pileCards.length > 0 ? [pile(pileCards)] : [];
  const fortUnits = section('fort').map(single);
  const dominantUnits = section('dominant').map(single);

  const blockLimit = right - (right - left) * MAX_BLOCK_RATIO;
  /** Runs of units leftward from the right edge, the first at the corner and a
   *  group gap between runs; returns each unit's slots. Past the block's
   *  widest they overlap toward the corner, whose card stays put. */
  const fromCorner = (runs: Unit[][]): Slot[][] => {
    const placed: Slot[][] = [];
    let edge = right;
    let gap = 0;
    for (const run of runs) {
      if (run.length === 0) continue;
      if (placed.length > 0) gap = groupGap;
      for (const unit of run) {
        const x = edge - gap - unit.w;
        placed.push(unit.place(x));
        edge = x;
        gap = CARD_GAP;
      }
    }
    const slots = placed.flat();
    if (slots.length > 0 && edge < blockLimit) {
      const anchor = Math.max(...slots.map(s => s.slotX));
      const f = anchor > edge ? Math.max(0, (anchor - blockLimit) / (anchor - edge)) : 1;
      for (const s of slots) s.slotX = anchor - (anchor - s.slotX) * f;
    }
    return placed;
  };

  // Fortress row on top, pile row under it at a fixed step (the Fortress row's
  // height, or a card's with no Fortress), pulled up as far as Territory needs.
  // One row when, with bare cards, the Fortress row would then show under a
  // fifth of a card: Territory's height alone decides, so attaching a card
  // never flips the block between the two.
  // Paint order inside the block: Fortresses, Dominants, the Artifacts beside
  // the pile, then the pile (face-down cards, then its top), each in the order
  // played.
  const nPile = pileUnits.length;
  const nArts = nPile + besidePile.length;
  const fortRow = fromCorner([fortUnits, dominantUnits]).flat();
  const pileRowUnits = fromCorner([[...pileUnits, ...besidePile]]);
  const pileRow = [...pileRowUnits.slice(nPile), ...pileRowUnits.slice(0, nPile)].flat();
  const twoRowBand = band(Math.max(heightOf(fortRow), heightOf(pileRow)));
  const pileRowTop = Math.max(
    twoRowBand.top,
    Math.min(twoRowBand.top + heightOf(fortRow) + CARD_GAP, twoRowBand.bottom - heightOf(pileRow)),
  );
  const bare = band(cardHeight);
  const twoRows =
    Math.min(bare.top + cardHeight + CARD_GAP, bare.bottom - cardHeight) - bare.top >= cardHeight * MIN_ROW_STRIP_RATIO;

  /** Block rows in paint order, each with its top. */
  let blockRows: { slots: Slot[]; top: number }[];
  if (twoRows) {
    blockRows = [{ slots: fortRow, top: twoRowBand.top }, { slots: pileRow, top: pileRowTop }];
  } else {
    const placed = fromCorner([[...pileUnits, ...besidePile], fortUnits, dominantUnits]);
    const slots = [...placed.slice(nArts), ...placed.slice(nPile, nArts), ...placed.slice(0, nPile)].flat();
    blockRows = [{ slots, top: band(heightOf(slots)).top }];
  }
  const blockSlots = blockRows.flatMap(r => r.slots);
  const blockLeft = blockSlots.length > 0 ? Math.min(...blockSlots.map(s => s.slotX)) : right + groupGap;
  /** Where the rows on the left must end. */
  const leftEdge = blockLeft - groupGap;

  // ---- Left side ----
  /** A group's units in the order its cards came: same-name tokens with nothing
   *  attached share a pile at the first one's place. */
  const unitsOf = (members: ArrangeCardInput[]): Unit[] => {
    const piles = new Map<string, ArrangeCardInput[]>();
    const runs: ArrangeCardInput[][] = [];
    for (const card of members) {
      if (card.isToken && !hasAttached(card)) {
        const run = piles.get(card.name);
        if (run) {
          run.push(card);
          continue;
        }
        piles.set(card.name, [card]);
        runs.push(piles.get(card.name)!);
      } else {
        runs.push([card]);
      }
    }
    return runs.map(run => (run.length === 1 ? single(run[0]) : pile(run)));
  };
  const leftGroups = [
    { units: unitsOf(section('hero')), ownRow: true },
    { units: unitsOf(section('evil')), ownRow: true },
    { units: unitsOf(section('other')), ownRow: false },
  ];
  /** Flow the left groups into rows that end short of the block. */
  const flowLeft = (oneRow: boolean): Slot[][] => {
    const edge = oneRow ? Infinity : leftEdge;
    const rows: Slot[][] = [[]];
    let rowEnd = left; // right edge of the last footprint in the current row
    const startRow = () => { rows.push([]); rowEnd = left; };
    for (const { units, ownRow } of leftGroups) {
      if (units.length === 0) continue;
      if (rows[rows.length - 1].length > 0) {
        const groupWidth = units.reduce((w, u) => w + u.w, 0) + CARD_GAP * (units.length - 1);
        const fitsHere = rowEnd + groupGap + groupWidth <= edge;
        const fitsFreshRow = left + groupWidth <= edge;
        if ((ownRow && !oneRow) || (!fitsHere && fitsFreshRow)) startRow();
      }
      units.forEach((unit, k) => {
        let x = rows[rows.length - 1].length === 0 ? left : rowEnd + (k === 0 ? groupGap : CARD_GAP);
        if (rows[rows.length - 1].length > 0 && x + unit.w > edge) {
          startRow();
          x = left;
        }
        rows[rows.length - 1].push(...unit.place(x));
        rowEnd = x + unit.w;
      });
    }
    return rows.filter(r => r.length > 0);
  };

  // ---- Vertical pass ----
  // Row tops, squeezed together (one factor for every step) until each row's
  // bottom is inside.
  const stack = (rows: Slot[][]) => {
    const heights = rows.map(heightOf);
    const { top, bottom } = band(Math.max(0, ...heights));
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
    // Room to spare goes above the Evil Characters: their row, and any after
    // it, move down together as far as all of them stay inside, so they sit on
    // the bottom edge, Heroes or not.
    const evilRow = rows.findIndex(row => territorySection(row[0].card.type, row[0].card.isFaceDown) === 'evil');
    if (evilRow >= 0) {
      const spare = Math.min(...rows.slice(evilRow).map((_, i) => bottom - tops[evilRow + i] - heights[evilRow + i]));
      if (spare > 0) for (let r = evilRow; r < rows.length; r++) tops[r] += spare;
    }
    // How much of each row's cards the next row leaves showing: the next
    // row's attached cards start at its top, so they cover this row's offset too.
    // A card in front starts lower than its host, so it is the first covered.
    let minStep = Infinity;
    for (let r = 0; r + 1 < rows.length; r++) {
      minStep = Math.min(minStep, tops[r + 1] - tops[r] - above(rows[r]) - below(rows[r]));
    }
    return { tops, minStep };
  };

  let rows = flowLeft(false);
  let stacked = stack(rows);
  // Stacked rows that would hide all but a sliver of each card read worse
  // than one row overlapping sideways (the Land of Bondage squeeze).
  if (stacked.minStep < cardHeight * MIN_ROW_STRIP_RATIO) {
    rows = flowLeft(true);
    stacked = stack(rows);
  }

  const orderedIds: string[] = [];
  const positions: TerritoryArrangement['positions'] = {};
  const put = (s: Slot, x: number, rowTop: number, row: Slot[]) => {
    orderedIds.push(s.card.id);
    positions[s.card.id] = { x: x + s.offsetX, y: rowTop + above(row) };
  };
  rows.forEach((row, r) => {
    // Squeeze a row that runs past the block so its last card ends there.
    const last = row.reduce<Slot | undefined>((a, s) => (!a || s.slotX + s.w > a.slotX + a.w ? s : a), undefined);
    const span = last ? last.slotX - left : 0;
    const room = last ? leftEdge - left - last.w : 0;
    const fx = last && last.slotX + last.w > leftEdge && span > 0 ? Math.max(0, room / span) : 1;
    for (const s of row) put(s, left + (s.slotX - left) * fx, stacked.tops[r], row);
  });
  for (const { slots, top } of blockRows) {
    for (const s of slots) put(s, s.slotX, top, slots);
  }

  return { orderedIds, positions };
}
