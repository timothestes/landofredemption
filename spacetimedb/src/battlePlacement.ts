// Pure placement helper for the battle auto-return routine (index.ts,
// autoReturnBattleCards). Extracted so the occupancy-aware free-spot logic can
// be unit-tested without a full reducer harness (same split as playField.ts).
// No spacetimedb imports — safe to bundle into `spacetime publish`.

export interface Pos {
  x: number;
  y: number;
}

/**
 * Collision radius in normalized (0–1) Territory units — roughly one card
 * footprint; nearer than this two cards visibly overlap. Kept below the fan
 * grid's 0.04 column pitch so distinct grid cells never reject each other.
 */
export const BATTLE_PLACE_COLLISION_R = 0.035;

const CARDS_PER_ROW = 10;

/** The i-th cell of the auto-fan grid (reading order), in normalized units.
 *  Geometry is unchanged from the old blind fan (mirrors move_cards_batch's
 *  territory auto-fan ~2982-2992). */
function gridCell(i: number): Pos {
  const col = i % CARDS_PER_ROW;
  const row = Math.floor(i / CARDS_PER_ROW);
  return { x: 0.03 + col * 0.04 + row * 0.02, y: 0.05 + row * 0.28 };
}

function collides(a: Pos, taken: Pos[]): boolean {
  return taken.some(
    (p) =>
      Math.abs(p.x - a.x) < BATTLE_PLACE_COLLISION_R &&
      Math.abs(p.y - a.y) < BATTLE_PLACE_COLLISION_R,
  );
}

// ── Home row (a card with no spot to go back to) ───────────────────────────
// A character that went into battle straight from a hand has no Territory
// spot of its own. It used to be fanned from the top-left corner at less than
// a card's width, wherever the owner's cards actually were: half on top of the
// last one home, and for an opponent (drawn mirrored) in the far right corner,
// away from their row. Now it joins the row that is already there.

/** Where the row starts in an empty Territory. */
export const HOME_ROW_LEFT = 0.03;
export const HOME_ROW_Y = 0.05;
/** Centre-to-centre spacing: a card's width on a phone (about 0.086 of the
 *  Territory), a card and a small gap on a desktop (0.066). */
export const HOME_PITCH = 0.09;
/** Right-most anchor: one phone card's width shy of the edge. */
const HOME_MAX_X = 0.9;
/** A second row, when the first is full: a desktop card (0.36 of the
 *  Territory's height) and a small gap further down. */
const HOME_ROW_PITCH = 0.4;
/** Lowest anchor at which a desktop card is still inside the Territory. */
const HOME_MAX_Y = 0.62;
/** Cards this close in y to the top-most card are one row with it. */
const HOME_ROW_TOLERANCE = 0.15;
/** A card's footprint for the overlap test: just under the pitch, so
 *  neighbours in a row never reject each other. */
export const HOME_CARD_W = 0.085;
export const HOME_CARD_H = 0.38;

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

function overlapsCard(a: Pos, taken: Pos[]): boolean {
  return taken.some((p) => Math.abs(p.x - a.x) < HOME_CARD_W && Math.abs(p.y - a.y) < HOME_CARD_H);
}

/**
 * The tidy spot for one more card, given every spot already spoken for: in
 * line with the top-most row of cards, one pitch to the right of the last
 * card in it. If the row has no room left on that side, the first gap in it
 * from the left; then a second row under it. An empty Territory starts its
 * row at the top-left. Null when none of those is clear of every card.
 */
function homeRowSpot(taken: Pos[]): Pos | null {
  let rowY = HOME_ROW_Y;
  let startX = HOME_ROW_LEFT;
  if (taken.length > 0) {
    const topY = Math.min(...taken.map((p) => p.y));
    const last = taken
      .filter((p) => p.y - topY < HOME_ROW_TOLERANCE)
      .reduce((a, b) => (b.x > a.x ? b : a));
    rowY = last.y;
    startX = last.x + HOME_PITCH;
  }
  for (let r = 0; r === 0 || rowY + r * HOME_ROW_PITCH <= HOME_MAX_Y; r++) {
    const y = round4(rowY + r * HOME_ROW_PITCH);
    const xs: number[] = [];
    if (r === 0) {
      for (let x = startX; x <= HOME_MAX_X; x += HOME_PITCH) xs.push(x);
    }
    for (let x = HOME_ROW_LEFT; x <= HOME_MAX_X && (r > 0 || x < startX); x += HOME_PITCH) xs.push(x);
    for (const x of xs) {
      const spot = { x: round4(x), y };
      if (!overlapsCard(spot, taken)) return spot;
    }
  }
  return null;
}

/**
 * Allocator for cards returning to an owner's Territory when a battle closes
 * with no spot of their own to go back to. Seed it with the positions already
 * occupied there — cards that never entered the battle, plus the exact origin
 * spots the origin-Territory survivors will reclaim. Each call hands out the
 * next place in the home row (homeRowSpot) and records it, so successive
 * returns line up side by side instead of stacking.
 *
 * Only when the rows are full does it fall back to the old overlapping fan
 * from the top-left corner: walk the fan grid from a running counter and skip
 * any cell that collides with an occupied point. That scan is capped so a
 * pathologically full board can't loop forever; past the cap it falls back to
 * the last raw grid cell tried.
 */
// ── Mass-band row (band_heroes_from_deck) ──────────────────────────────────
// Creation of the World drops a whole deck's worth of Genesis Heroes into the
// Field of Battle at once. Unlike the auto-return fan above, this lands in the
// 'battle' band — a strip barely taller than one card — so the group is a
// single horizontal row, packed tight against the RIGHT end of the band. The
// left portion stays clear rather than the arrivals spreading edge to edge and
// swamping the band.

/** Left-most anchor a banded Hero may take. */
export const BAND_LEFT_EDGE = 0.02;
/** Right-most anchor a banded Hero may take — one card width shy of the edge,
 *  so the card body stays inside the band. */
export const BAND_RIGHT_EDGE = 0.93;
/** Comfortable centre-to-centre spacing: one card width (~0.065 of the band's
 *  width at the reference layout) plus a hair of gap. */
export const BAND_PITCH = 0.075;
/** Vertical anchor for the row, in the activator's own coordinate frame. */
export const BAND_ROW_Y = 0.05;

/**
 * X anchors for `count` cards packed tight against the right end of the band,
 * in reading order (index 0 is left-most, the last index sits on
 * BAND_RIGHT_EDGE). Uses the comfortable pitch when the group fits and
 * compresses into an overlapping fan when it doesn't, so a 20-Hero band never
 * runs off the left edge.
 */
export function bandRowSlots(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [BAND_RIGHT_EDGE];
  const available = BAND_RIGHT_EDGE - BAND_LEFT_EDGE;
  const pitch = Math.min(BAND_PITCH, available / (count - 1));
  const startX = BAND_RIGHT_EDGE - (count - 1) * pitch;
  return Array.from({ length: count }, (_, i) => startX + i * pitch);
}

export function makeFreeSpotAllocator(occupied: Pos[] = []): () => Pos {
  const taken: Pos[] = [...occupied];
  let i = 0;
  return () => {
    const home = homeRowSpot(taken);
    if (home) {
      taken.push(home);
      return home;
    }
    let chosen: Pos | null = null;
    let last: Pos = gridCell(0);
    for (let tries = 0; tries < 200; tries++) {
      last = gridCell(i);
      i++;
      if (!collides(last, taken)) {
        chosen = last;
        break;
      }
    }
    const spot = chosen ?? last;
    taken.push(spot);
    return spot;
  };
}
