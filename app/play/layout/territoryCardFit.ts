/**
 * How much to shrink one territory's cards while the Field of Battle band is
 * open.
 *
 * A territory card's position is stored as a fraction of the territory's
 * height, but the card itself is a fixed size. When the band opens and
 * squeezes a territory, every row moves closer to the one above it while the
 * cards stay full size, so a second row lands on top of the first and the
 * bottom row is pushed up off its spot.
 *
 * The answer is the largest size, up to full, at which:
 *  - two cards that were clear, or nearly clear, of each other at full size are
 *    clear (cards the player stacked on purpose are left stacked), and
 *  - every card that fit inside the territory at full size still fits.
 * It never goes below the territory's own squeeze (zoneHeight / idleHeight),
 * which already satisfies both.
 *
 * `positions` are the stored, owner-local fractions (0-1) of the territory's
 * width and height. The opponent's cards are drawn point-mirrored, so the same
 * geometry holds for both sides without flipping.
 */
export function territoryCardFitScale(
  positions: ReadonlyArray<{ x: number; y: number }>,
  card: { cardWidth: number; cardHeight: number },
  zoneWidth: number,
  zoneHeight: number,
  idleHeight: number,
): number {
  if (positions.length === 0 || zoneHeight >= idleHeight || card.cardHeight <= 0) return 1;

  // Positions are write-clamped against the full-size card, so a card parked
  // at the bottom edge sits a rounding error away from it.
  const SLACK_PX = 0.5;
  // Rows dropped by hand often clip each other by a few pixels. Only a deeper
  // overlap than this (a quarter of a card) reads as a stack made on purpose.
  const STACK_OVERLAP = 0.25;
  const h = card.cardHeight;
  let scale = 1;

  for (const p of positions) {
    const roomBelow = 1 - p.y;
    if (roomBelow * idleHeight >= h - SLACK_PX) {
      scale = Math.min(scale, (roomBelow * zoneHeight) / h);
    }
  }

  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const dx = Math.abs(positions[i].x - positions[j].x) * zoneWidth;
      if (dx >= card.cardWidth) continue; // side by side: never touch vertically
      const dy = Math.abs(positions[i].y - positions[j].y);
      if (dy * idleHeight < h * (1 - STACK_OVERLAP)) continue; // stacked at full size
      scale = Math.min(scale, (dy * zoneHeight) / h);
    }
  }

  return Math.max(scale, zoneHeight / idleHeight);
}
