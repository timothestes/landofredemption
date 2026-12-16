import { describe, expect, it } from 'vitest';
import { boxAtSeat, placeSeat, seatIn, type Seat, type SeatInput } from '../timSeat';
import type { Rect } from '../tutorBubblePlacement';

// The desktop table at 1440 x 900 with a battle open, as measured in lesson 1.
const bounds: Rect = { left: 0, top: 48, width: 1152, height: 852 };
const zone: Rect = { left: 5, top: 362, width: 935, height: 143 };
const hand: Rect = { left: 5, top: 772, width: 1140, height: 128 };
const room: Rect = { left: 5, top: 505, width: 935, height: 267 };
const samsonHome: Rect = { left: 33, top: 515, width: 62, height: 86 };
const charioteersHome: Rect = { left: 117, top: 587, width: 62, height: 86 };
const souls: Rect[] = [0, 1, 2].map((i) => ({ left: 11 + i * 57, top: 695, width: 52, height: 72 }));
const TIM = 132;
const desk: Omit<SeatInput, 'seat' | 'size'> = {
  bounds,
  room,
  timWidth: TIM,
  compact: false,
  target: null,
  avoid: [zone, hand],
  idle: [samsonHome, charioteersHome, ...souls],
  shapes: [{ width: 500, heights: [198, 177, 150] }, { width: 400, heights: [252, 231, 177] }],
};
const threeRows = { width: 500, height: 150 };

// And on a phone held sideways: a strip 90 px tall.
const phone: Omit<SeatInput, 'seat' | 'size'> = {
  bounds: { left: 0, top: 48, width: 844, height: 342 },
  room: { left: 2, top: 240, width: 755, height: 90 },
  timWidth: 68,
  compact: true,
  target: null,
  avoid: [{ left: 2, top: 147, width: 755, height: 93 }, { left: 2, top: 330, width: 842, height: 60 }],
  idle: [{ left: 25, top: 240, width: 59, height: 50 }, { left: 5, top: 291, width: 39, height: 40 }, { left: 46, top: 291, width: 39, height: 40 }],
  shapes: [500, 475, 450, 425, 400].map((width) => ({ width, heights: [79] })),
};

const boxOf = (p: { left: number; top: number }, size: { width: number; height: number }): Rect => ({ left: p.left, top: p.top, ...size });
const overlap = (a: Rect, b: Rect) => {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
};
const sameSeat = (a: Seat, b: Seat) => expect({ x: a.x, y: a.y, side: a.side }).toEqual({ x: b.x, y: b.y, side: b.side });

describe('a seat and the box round it', () => {
  it('is the middle of his own end of the box', () => {
    const box: Rect = { left: 100, top: 600, width: 500, height: 150 };
    expect(seatIn(box, 'left', TIM)).toEqual({ x: 166, y: 675, side: 'left' });
    expect(seatIn(box, 'right', TIM)).toEqual({ x: 534, y: 675, side: 'right' });
  });

  it('leaves him where he is when the balloon grows or the box gets narrower', () => {
    for (const side of ['left', 'right'] as const) {
      const seat = seatIn({ left: 100, top: 600, width: 500, height: 150 }, side, TIM);
      for (const size of [{ width: 500, height: 122 }, { width: 500, height: 176 }, { width: 400, height: 204 }]) {
        sameSeat(seatIn(boxAtSeat(seat, size, TIM), side, TIM), seat);
      }
    }
  });
});

describe('his seat for a battle', () => {
  it('is under the battle zone and against the hand, clear of the cards on his side', () => {
    const p = placeSeat({ ...desk, seat: null, size: threeRows });
    const box = boxOf(p, threeRows);
    expect(p.cramped).toBe(false);
    expect(box.top).toBeGreaterThanOrEqual(zone.top + zone.height);
    for (const rect of [...desk.avoid, ...desk.idle!]) expect(overlap(box, rect)).toBe(0);
    // His longest line, four rows with a hint under them, ends at the hand.
    const longest = boxAtSeat(p.seat, { width: 500, height: 198 }, TIM);
    expect(hand.top - (longest.top + longest.height)).toBeGreaterThanOrEqual(0);
    expect(hand.top - (longest.top + longest.height)).toBeLessThanOrEqual(16);
  });

  it('has room for his longest lines in the narrow box too', () => {
    const inTheWayOfTheWideOne: Rect = { left: 5, top: 515, width: 480, height: 86 };
    const p = placeSeat({ ...desk, idle: [inTheWayOfTheWideOne], seat: null, size: threeRows });
    expect(p.width).toBe(400);
    const longest = boxAtSeat(p.seat, { width: 400, height: 252 }, TIM);
    expect(overlap(longest, hand)).toBe(0);
    expect(overlap(longest, zone)).toBe(0);
  });

  it('is at the right of the strip on a phone, clear of the buttons on the bar of places', () => {
    const size = { width: 500, height: 68 };
    const p = placeSeat({ ...phone, seat: null, size });
    expect(p.cramped).toBe(false);
    expect(p.side).toBe('left');
    // Mine, Theirs, and one place to go end at 236; Cancel starts at 758.
    expect(p.left).toBeGreaterThan(236);
    expect(p.left + size.width).toBeLessThan(758);
  });

  it('stays his through every line of the battle, whatever the line points at', () => {
    const first = placeSeat({ ...desk, seat: null, size: threeRows });
    const targets: Array<Rect | null> = [
      null,
      { left: 318, top: 391, width: 60, height: 85 }, // their Hero
      { left: 566, top: 391, width: 60, height: 85 }, // the blocker
      { left: 400, top: 482, width: 145, height: 17 }, // the totals
      { left: 11, top: 466, width: 131, height: 32 }, // Battle Lost
      { left: 420, top: 775, width: 64, height: 90 }, // a card in the hand
      { left: 972, top: 678, width: 52, height: 72 }, // the discard pile
      { left: 11, top: 114, width: 109, height: 74 }, // their souls
    ];
    for (const target of targets) {
      for (const height of [122, 150, 176]) {
        const p = placeSeat({ ...desk, seat: first.seat, size: { width: 500, height }, target });
        expect(p.spot).toBe('stay');
        sameSeat(p.seat, first.seat);
        expect(p.width).toBeNull();
      }
    }
  });

  it('stays his when a card may be dragged through it', () => {
    const first = placeSeat({ ...desk, seat: null, size: threeRows });
    const across: Rect = { left: 300, top: 505, width: 500, height: 267 };
    sameSeat(placeSeat({ ...desk, seat: first.seat, size: threeRows, ways: [[[across]]] }).seat, first.seat);
  });

  it('is given up for what the learner needs, and the new one is the nearest clear place', () => {
    const first = placeSeat({ ...desk, seat: null, size: threeRows });
    const box = boxOf(first, threeRows);
    // A window over the left of the table and into his box, with room past its right edge.
    const chooser: Rect = { left: 60, top: 250, width: 280, height: box.top + 80 - 250 };
    const p = placeSeat({ ...desk, seat: first.seat, size: threeRows, avoid: [...desk.avoid, chooser] });
    expect(p.spot).not.toBe('stay');
    expect(overlap(boxOf(p, threeRows), chooser)).toBe(0);
    expect(Math.hypot(p.seat.x - first.seat.x, p.seat.y - first.seat.y)).toBeLessThan(200);
  });

  it('is not given up for the edge of something', () => {
    const first = placeSeat({ ...desk, seat: null, size: threeRows });
    const box = boxOf(first, threeRows);
    const edge: Rect = { left: box.left, top: box.top - 60, width: 60, height: 66 };
    sameSeat(placeSeat({ ...desk, seat: first.seat, size: threeRows, avoid: [...desk.avoid, edge] }).seat, first.seat);
  });
});

describe('with no clear room under the battle zone', () => {
  // Lesson 7's last battle: seven cards in two rows across the territory.
  const heroes: Rect[] = [117, 201].map((left) => ({ left, top: 515, width: 62, height: 86 }));
  const row: Rect[] = [313, 397, 510, 594, 678].map((left) => ({ left, top: 587, width: 62, height: 86 }));
  const crowded = { ...desk, idle: [...heroes, ...row, ...souls.slice(0, 2)] };

  it('covers a card nothing is asked of sooner than he goes up to the opponent\'s side', () => {
    const p = placeSeat({ ...crowded, seat: null, size: threeRows });
    expect(p.top).toBeGreaterThanOrEqual(zone.top + zone.height);
    expect(p.cramped).toBe(false);
    const box = boxOf(p, { ...threeRows, width: p.width! });
    expect(crowded.idle.filter((card) => overlap(box, card) > (card.width * card.height) / 2).length).toBeLessThanOrEqual(3);
  });

  it('squeezes in under the Heroes a line offers, high enough for a longer line once they have gone to battle', () => {
    // Lesson 6's last battle: any Hero will do, all along the territory, 171 px above the hand.
    const offered: Rect[] = [33, 117, 201, 285, 369, 453, 537, 621, 705, 789].map((left) => ({ left, top: 515, width: 62, height: 86 }));
    const p = placeSeat({ ...desk, idle: souls, avoid: [...desk.avoid, ...offered], seat: null, size: threeRows });
    const box = boxOf(p, { ...threeRows, width: p.width! });
    for (const hero of offered) expect(overlap(box, hero)).toBeLessThanOrEqual(2 * hero.width);
    expect(box.top).toBeGreaterThan(zone.top + zone.height);
    const next = placeSeat({ ...desk, seat: p.seat, size: { width: p.width!, height: 177 } });
    expect(next.spot).toBe('stay');
  });

  it('steps off such a card for the line that asks for it', () => {
    const first = placeSeat({ ...crowded, seat: null, size: threeRows });
    const size = { ...threeRows, width: first.width! };
    const under = crowded.idle.find((card) => overlap(boxOf(first, size), card) > 500)!;
    expect(under).toBeDefined();
    const p = placeSeat({ ...crowded, idle: crowded.idle.filter((card) => card !== under), target: under, seat: first.seat, size });
    expect(overlap(boxOf(p, { ...size, width: p.width ?? size.width }), under)).toBeLessThanOrEqual(2 * under.height);
  });
});

describe('on a phone with cards all along the territory', () => {
  // Lesson 7's first battle: Storehouse, the Ark, and the two Heroes to choose from.
  const inARow = (lefts: number[]): Rect[] => lefts.map((left) => ({ left, top: 240, width: 59, height: 50 }));
  const [storehouse, ark, joab, asahel] = inARow([141, 170, 199, 231]);
  const size = { width: 500, height: 68 };
  const widthOf = (p: { width: number | null }) => p.width ?? size.width;

  it('covers an idle card with the wide box sooner than his lines run to five rows in a narrow one', () => {
    const p = placeSeat({ ...phone, idle: [storehouse, ark, joab, asahel], seat: null, size });
    expect(widthOf(p)).toBe(500);
    expect(p.cramped).toBe(false);
  });

  it('keeps off the Heroes the line asks for, in the widest box that does', () => {
    const p = placeSeat({ ...phone, idle: [storehouse, ark], avoid: [...phone.avoid, joab, asahel], seat: null, size });
    expect(p.left).toBeGreaterThanOrEqual(asahel.left + asahel.width);
    expect(p.left + widthOf(p)).toBeLessThanOrEqual(phone.room!.left + phone.room!.width);
    expect(widthOf(p)).toBe(450);
    expect(p.cramped).toBe(false);
  });

  it('runs on over the piles beside the strip, not into a narrow box, for a card in the middle of it', () => {
    // The same lesson with the territory tidied: the Ark has cards on one side and nothing on the other.
    const middle: Rect = { left: 294, top: 240, width: 59, height: 50 };
    const first = placeSeat({ ...phone, seat: null, size });
    const p = placeSeat({ ...phone, seat: first.seat, size, target: middle });
    const box = boxOf(p, { ...size, width: widthOf(p) });
    expect(overlap(box, middle)).toBe(0);
    expect(widthOf(p)).toBeGreaterThanOrEqual(450);
    expect(box.left + box.width).toBeLessThanOrEqual(phone.bounds.width);
    expect(box.top).toBeGreaterThanOrEqual(phone.room!.top);
  });

  it('does not stir when the Artifact under the one he sits beside is asked for', () => {
    // They are piled, each showing 9 px from under the next.
    const onTop: Rect = { left: 447, top: 240, width: 59, height: 50 };
    const under: Rect = { ...onTop, left: 438 };
    const first = placeSeat({ ...phone, seat: null, size });
    const beside = placeSeat({ ...phone, seat: first.seat, size, target: onTop });
    const p = placeSeat({ ...phone, seat: beside.seat, size: { ...size, width: widthOf(beside) }, target: under });
    expect(p.spot).toBe('stay');
    sameSeat(p.seat, beside.seat);
  });

  it('crosses to the other side of a card that is rung under him, still by the hand', () => {
    const first = placeSeat({ ...phone, seat: null, size });
    const ring: Rect = { left: 479, top: 240, width: 61, height: 53 };
    const p = placeSeat({ ...phone, seat: first.seat, size, target: ring });
    const box = boxOf(p, { ...size, width: widthOf(p) });
    expect(overlap(box, ring)).toBe(0);
    expect(box.top).toBeGreaterThanOrEqual(phone.room!.top);
  });
});

describe('a long line on a phone', () => {
  // Four rows, set close: as tall as the strip.
  const long = { width: 500, height: 90 };
  // Cards in the hand stand a little out of it.
  const asked: Rect = { left: 291, top: 326, width: 52, height: 64 };
  const first = placeSeat({ ...phone, seat: null, size: { width: 500, height: 68 } });

  it('is said from the same seat, in the middle of the strip, and reaches neither the totals nor the hand', () => {
    for (const target of [null, asked]) {
      const p = placeSeat({ ...phone, seat: first.seat, size: long, target });
      expect(p.spot).toBe('stay');
      sameSeat(p.seat, first.seat);
      expect(p.top).toBeGreaterThanOrEqual(phone.room!.top - 1);
      expect(p.top + long.height).toBeLessThanOrEqual(phone.room!.top + phone.room!.height + 1);
    }
  });

  it('finds him at the same height whether or not the first line of the battle asks for a card in the hand', () => {
    const plain = placeSeat({ ...phone, seat: null, size: long });
    const asking = placeSeat({ ...phone, seat: null, size: long, target: asked });
    sameSeat(asking.seat, plain.seat);
  });
});

describe('the line after the opponent has been thinking', () => {
  const size = { width: 500, height: 150 };
  const seat = seatIn({ left: 12, top: 115, ...size }, 'left', TIM);
  const keep = { ...desk, room: null, idle: undefined, shapes: [{ width: size.width, heights: [size.height] }] };

  it('is said from where he sits, with what it points at across the table', () => {
    const p = placeSeat({ ...keep, seat, size, target: { left: 951, top: 466, width: 50, height: 70 } });
    expect(p.spot).toBe('stay');
    sameSeat(p.seat, seat);
  });

  it('moves him off a card that has landed under him, and no further than he must', () => {
    const landed: Rect = { left: 320, top: 240, width: 62, height: 86 };
    const p = placeSeat({ ...keep, seat, size, avoid: [...keep.avoid, landed] });
    expect(overlap(boxOf(p, size), landed)).toBe(0);
    expect(Math.hypot(p.seat.x - seat.x, p.seat.y - seat.y)).toBeLessThan(60);
    expect(p.side).toBe('left');
  });
});

describe('when he has to leave his seat in a battle', () => {
  const size = { width: 400, height: 150 };
  // Lesson 7's last battle on a desktop: he is at the left end of the box, and the line rings the Ark under him.
  const seat: Seat = { x: 606, y: 669, side: 'left' };
  const ark: Rect = { left: 594, top: 587, width: 62, height: 86 };

  it('changes sides with his balloon sooner than he crosses the table', () => {
    const p = placeSeat({ ...desk, seat, size, target: ark });
    expect(overlap(boxOf(p, { ...size, width: p.width! }), ark)).toBe(0);
    expect(p.side).toBe('right');
    expect(Math.abs(p.seat.x - seat.x)).toBeLessThan(120);
  });

  it('goes no further for a card the line has no use for', () => {
    const bare = placeSeat({ ...desk, idle: [], seat, size, target: ark });
    const crowded = placeSeat({ ...desk, idle: [300, 384, 468].map((left) => ({ left, top: 587, width: 62, height: 86 })), seat, size, target: ark });
    sameSeat(crowded.seat, bare.seat);
  });

  it('only turns his balloon round when that is enough', () => {
    const atTheRight: Seat = { x: 500, y: 665, side: 'right' };
    const underTheBalloon: Rect = { left: 150, top: 615, width: 62, height: 86 };
    const p = placeSeat({ ...desk, seat: atTheRight, size: { width: 500, height: 150 }, target: underTheBalloon });
    expect(p.side).toBe('left');
    expect(Math.hypot(p.seat.x - atTheRight.x, p.seat.y - atTheRight.y)).toBeLessThan(20);
  });

  it('keeps his head at the left end on a phone', () => {
    const p = placeSeat({ ...phone, seat: { x: 287, y: 285, side: 'left' }, size: { width: 500, height: 68 }, target: { left: 479, top: 240, width: 61, height: 53 } });
    expect(p.side).toBe('left');
  });
});

describe('with the soul chooser open over the battle zone', () => {
  // Two or three Lost Souls to choose from: it ends 151 px above the hand.
  const chooser: Rect = { left: 260, top: 326, width: 424, height: 296 };

  it('finds the room left between it and the hand, and does not go up to the opponent\'s side', () => {
    const p = placeSeat({
      ...desk, avoid: [...desk.avoid, chooser], seat: { x: 526, y: 669, side: 'left' }, size: { width: 400, height: 177 },
    });
    expect(p.seat.y).toBeGreaterThan(chooser.top + chooser.height);
    expect(Math.hypot(p.seat.x - 526, p.seat.y - 669)).toBeLessThan(60);
    const threeRowBox = boxAtSeat(p.seat, { width: p.width!, height: 150 }, TIM);
    expect(threeRowBox.top).toBeGreaterThanOrEqual(chooser.top + chooser.height);
    expect(threeRowBox.top + threeRowBox.height).toBeLessThanOrEqual(hand.top + 1);
  });

  it('comes down over the hand when there is no such room', () => {
    // 1280 x 720: 88 px between the chooser and the hand, which is not kept clear while a soul is chosen.
    const small: Rect = { left: 197, top: 236, width: 425, height: 296 };
    const seat: Seat = { x: 238, y: 515, side: 'left' };
    const size = { width: 400, height: 150 };
    const p = placeSeat({
      ...desk,
      bounds: { left: 0, top: 48, width: 1000, height: 672 },
      room: { left: 5, top: 408, width: 812, height: 212 },
      avoid: [small], idle: undefined, target: small, seat, size, margin: 2, clearance: 0,
    });
    const box = boxAtSeat(p.seat, { ...size, width: p.width! }, TIM);
    expect(overlap(box, small)).toBeLessThanOrEqual(2 * small.width);
    expect(box.top).toBeGreaterThan(small.top);
    expect(Math.hypot(p.seat.x - seat.x, p.seat.y - seat.y)).toBeLessThan(140);
  });
});
