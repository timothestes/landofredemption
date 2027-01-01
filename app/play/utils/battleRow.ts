// How the battle keeps itself tidy (gear menu, Auto Organize). Two halves:
//
// 1. What is stored. A card set down in the battle is given a place that says
//    which side it fights for and which character it is with: characters stand
//    in slots of their own, and an Enhancement lies on its character
//    (battleSpots). Nothing moves these places afterwards, so an Enhancement
//    never changes characters when one leaves, and tidying is no move that
//    could be undone.
// 2. What is drawn. Each screen lays out both rows for itself from those
//    places (layOutBattle), so a phone and a computer each use their own room.
//    From the middle outward: each character with its Enhancements beside it,
//    then the cards that are with nobody.
//
// Pure numbers. A side's own frame runs from 0.5 at the middle to 1 at its
// outer end, whoever owns the card; a card's stored place is in its owner's.

export type BattleHalf = 'my' | 'opponent';

export interface BattleRowCard {
  id: string;
  owner: BattleHalf;
  /** As stored, the owner's frame. */
  posX: number;
  posY: number;
  /** The order the owner's cards came in. */
  zoneIndex: number;
  /** 'character' and 'enhancement' only for face-up cards: a face-down one is
   *  always 'other', so where it lies says nothing about what it is. */
  kind: 'character' | 'enhancement' | 'other';
  /** Cards attached to it, drawn from its spot: behind it towards the middle, in front of it outward. */
  behind?: number;
  inFront?: number;
}

/** A card's size as a fraction of the battle, for stored places only. The same
 *  number on every device, so all of them read a place the same way. */
const CARD_W = 0.07;
const CARD_H = 0.65;
/** Slots for characters: along the row, then a little higher and lower. */
const SLOT_X = [0, 1, 2, 3].map((n) => 0.6 + n * CARD_W * 1.1);
const SLOT_Y = [0.19, 0.05, 0.33, 0.12];
/** Where the first character of a side goes, in its owner's frame. */
export const FIRST_SLOT = { x: SLOT_X[0], y: SLOT_Y[0] };
/** How far out on its character each Enhancement lies, in card widths: less than
 *  the distance to the next slot, so a place names one character. A player with
 *  Auto Organize off sees the cards here. */
const ON_CHARACTER = [1 / 3, 2 / 3, 1 / 2, 5 / 6];
const SAME = 0.004;

const round = (n: number) => Math.round(n * 10_000) / 10_000;
const across = (x: number, y: number) => ({ x: 1 - x - CARD_W, y: 1 - y - CARD_H });

/** Which side a stored place is on. */
export function halfOf(card: Pick<BattleRowCard, 'owner' | 'posX'>): BattleHalf {
  const own = card.posX + CARD_W / 2 >= 0.5;
  return own ? card.owner : card.owner === 'my' ? 'opponent' : 'my';
}

/** A card's place in the frame of the side it is on. */
function inHalf(card: BattleRowCard) {
  return halfOf(card) === card.owner ? { x: card.posX, y: card.posY } : across(card.posX, card.posY);
}

/** The character an Enhancement is with, by where it was put down; null when it is with nobody. */
function characterOf(card: BattleRowCard, characters: readonly BattleRowCard[]): BattleRowCard | null {
  if (card.kind !== 'enhancement') return null;
  const at = inHalf(card);
  // Put on its character by battleSpots.
  for (const c of characters) {
    const on = inHalf(c);
    const out = (at.x - on.x) / CARD_W;
    if (Math.abs(at.y - on.y) < SAME && ON_CHARACTER.some((n) => Math.abs(n - out) < SAME / CARD_W)) return c;
  }
  // Dropped by a player with Auto Organize off: the character it covers most, if a quarter or more.
  let best: BattleRowCard | null = null;
  let most = 0.25;
  for (const c of characters) {
    const on = inHalf(c);
    const area = Math.max(0, 1 - Math.abs(at.x - on.x) / CARD_W) * Math.max(0, 1 - Math.abs(at.y - on.y) / CARD_H);
    if (area >= most) {
      most = area;
      best = c;
    }
  }
  return best;
}

interface Group {
  character: BattleRowCard | null;
  cards: BattleRowCard[];
}

/** One side's cards, from the middle outward. */
function groupsOf(cards: readonly BattleRowCard[], half: BattleHalf): Group[] {
  const row = cards
    .filter((c) => halfOf(c) === half)
    // The other player's cards count in their own order, so a borrowed character comes last.
    .sort((a, b) => Number(a.owner !== half) - Number(b.owner !== half) || a.zoneIndex - b.zoneIndex);
  const characters = row.filter((c) => c.kind === 'character');
  const groups: Group[] = characters.map((c) => ({ character: c, cards: [c] }));
  const loose: Group = { character: null, cards: [] };
  for (const card of row) {
    if (card.kind === 'character') continue;
    const on = characterOf(card, characters);
    (groups.find((g) => g.character === on && on) ?? loose).cards.push(card);
  }
  return loose.cards.length > 0 ? [...groups, loose] : groups;
}

// ---- Drawing ----

/** Distances from one card to the next, in card widths. */
const WHOLE = 1.06;
const GROUP_WHOLE = 1.24;
const GROUP_NEAR = 1.1;
/** Enough of a card to see its picture and read its numbers. */
const HALF_SHOWN = 0.45;
/** Its icon box with the numbers: the least that ever shows while the row fits. */
const STRIP = 0.22;
/** How far an attached card sticks out from its host. */
const ATTACHED = 0.18;

/** Tried in turn until the row fits: Enhancements slide under each other first,
 *  then the characters' groups, then everything. */
const STAGES = [
  { within: WHOLE, between: GROUP_WHOLE },
  { within: WHOLE, between: GROUP_NEAR },
  { within: HALF_SHOWN, between: GROUP_NEAR },
  { within: HALF_SHOWN, between: HALF_SHOWN },
  { within: STRIP, between: STRIP },
];

export interface BattleArea {
  /** The middle of the battle, and how much of it on each side belongs to the buttons and totals. */
  midX: number;
  middle: number;
  /** From the middle of the battle to its outer end. */
  halfWidth: number;
  cardWidth: number;
}

/**
 * Each card's left edge, and the order to paint them in (from the middle
 * outward, so a covered card shows the edge with its numbers). A side's newest
 * card is never covered by the next one while the row can still fit. Cards are
 * never shrunk or piled.
 */
export function layOutBattle(cards: readonly BattleRowCard[], area: BattleArea): { x: Map<string, number>; order: string[] } {
  const x = new Map<string, number>();
  const order: string[] = [];
  const w = area.cardWidth;
  const room = (area.halfWidth - area.middle) / w;
  for (const half of ['opponent', 'my'] as const) {
    const groups = groupsOf(cards, half);
    const row = groups.flatMap((g) => g.cards.map((card, i) => ({ card, first: i === 0 })));
    if (row.length === 0) continue;
    const newest = row.filter((r) => r.card.owner === half)
      .reduce<BattleRowCard | null>((best, r) => (best && best.zoneIndex > r.card.zoneIndex ? best : r.card), null);
    // Room for what is attached: before a card with something behind it, after one with something in front.
    const lead = row.map((r, i) => ATTACHED * ((r.card.behind ?? 0) + (i > 0 ? row[i - 1].card.inFront ?? 0 : 0)));
    const steps = ({ within, between }: (typeof STAGES)[number]) => row.map((r, i) => {
      if (i === 0) return lead[0];
      const step = r.first ? between : within;
      return lead[i] + (row[i - 1].card === newest ? Math.max(step, 1.02) : step);
    });
    const tail = 1 + ATTACHED * (row[row.length - 1].card.inFront ?? 0);
    const long = (s: number[]) => s.reduce((a, b) => a + b, tail);
    let at = steps(STAGES[0]);
    for (let i = 1; i < STAGES.length && long(at) > room; i++) {
      const tighter = steps(STAGES[i]);
      const saved = long(at) - long(tighter);
      const part = saved > 0 ? Math.min(1, (long(at) - room) / saved) : 0;
      at = at.map((s, n) => s + (tighter[n] - s) * part);
    }
    // Still too long: the whole row closes up, the newest card too.
    if (long(at) > room) {
      const part = Math.max(0, room - tail) / Math.max(long(at) - tail, 0.001);
      at = at.map((s) => s * part);
    }
    let out = 0;
    row.forEach(({ card }, i) => {
      out += at[i];
      const edge = area.middle + out * w;
      x.set(card.id, half === 'my' ? area.midX + edge : area.midX - edge - w);
      order.push(card.id);
    });
  }
  return { x, order };
}

// ---- Storing ----

/** The first free slot on a side: clear of every card there, or at least of the characters. */
function freeSlot(half: BattleHalf, cards: readonly BattleRowCard[]) {
  const there = cards.filter((c) => halfOf(c) === half);
  const slots = SLOT_Y.flatMap((y) => SLOT_X.map((x) => ({ x, y })));
  const clear = (of: readonly BattleRowCard[], by: number) => slots.find((s) =>
    of.map(inHalf).every((t) => Math.abs(t.y - s.y) > SAME || Math.abs(t.x - s.x) >= CARD_W * by));
  return clear(there, 0.8) ?? clear(there.filter((c) => c.kind === 'character'), 0.8) ?? slots[slots.length - 1];
}

/** A card being set down in the battle, and where its middle is on this screen. */
export interface BattleDrop {
  card: Omit<BattleRowCard, 'posX' | 'posY'>;
  centerX: number;
}

/**
 * The place to store for each card set down. It joins the side it was dropped
 * on. The middle, with the buttons, belongs to neither: there a card already in
 * battle stays on its side, and a new one goes to its owner's. An Enhancement
 * goes with the nearest character of that side. A card that stays on its side,
 * with its character, keeps its place.
 */
export function battleSpots(drops: readonly BattleDrop[], cards: readonly BattleRowCard[], area: BattleArea): Record<string, { x: number; y: number }> {
  const spots: Record<string, { x: number; y: number }> = {};
  const drawn = layOutBattle(cards, area).x;
  const middleOf = new Map([...drawn].map(([id, x]) => [id, x + area.cardWidth / 2]));
  for (const d of drops) middleOf.set(d.card.id, d.centerX);
  const now = new Map(cards.map((c) => [c.id, c]));

  const put = (d: BattleDrop, half: BattleHalf, place: { x: number; y: number }) => {
    const own = half === d.card.owner ? place : across(place.x, place.y);
    const spot = { x: round(own.x), y: round(own.y) };
    spots[d.card.id] = spot;
    now.set(d.card.id, { ...d.card, posX: spot.x, posY: spot.y });
  };
  const stay = (was: BattleRowCard) => { spots[was.id] = { x: was.posX, y: was.posY }; };

  // Characters first: an Enhancement dropped with them can go on one.
  for (const d of [...drops].sort((a, b) => Number(b.card.kind === 'character') - Number(a.card.kind === 'character'))) {
    const was = now.get(d.card.id);
    const off = d.centerX - area.midX;
    const half = Math.abs(off) < area.middle ? (was ? halfOf(was) : d.card.owner) : off > 0 ? 'my' : 'opponent';
    const others = [...now.values()].filter((c) => c.id !== d.card.id);

    if (d.card.kind === 'enhancement') {
      const characters = others.filter((c) => c.kind === 'character' && halfOf(c) === half);
      // Nearest to the character or to any card already beside it.
      let nearest: BattleRowCard | null = null;
      let least = Infinity;
      for (const c of [...others, ...(was && halfOf(was) === half ? [was] : [])]) {
        if (halfOf(c) !== half) continue;
        const character = c.kind === 'character' ? c : characterOf(c, characters);
        // Its own place counts where it is drawn, not where it was dropped.
        const at = c === was ? (drawn.get(c.id) ?? Infinity) + area.cardWidth / 2 : middleOf.get(c.id) ?? Infinity;
        const distance = Math.abs(at - d.centerX);
        if (character && distance < least) {
          least = distance;
          nearest = character;
        }
      }
      if (nearest) {
        if (was && halfOf(was) === half && characterOf(was, characters) === nearest) {
          stay(was);
          continue;
        }
        const on = inHalf(nearest);
        const used = others.filter((c) => halfOf(c) === half && characterOf(c, characters) === nearest).map((c) => inHalf(c).x);
        const out = ON_CHARACTER.map((n) => on.x + n * CARD_W);
        put(d, half, { x: out.find((p) => used.every((u) => Math.abs(u - p) > SAME)) ?? out[out.length - 1], y: on.y });
        continue;
      }
    }
    if (was && halfOf(was) === half) stay(was);
    else put(d, half, freeSlot(half, others));
  }
  return spots;
}
