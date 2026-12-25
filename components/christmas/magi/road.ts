import { HAZARDS, HEROD_AHEAD, LEGS, WAKE, WINDUP, isOverhead, type CardKey, type HazardKind, type Road } from './game';

/**
 * Makes a new road to Bethlehem. Everything is placed by where they meet it,
 * and not by where it stands before it starts to move, so there is always time
 * to be back on their feet for the next thing. A man alone can walk every road, and
 * can climb the roofs to find a friend: the tests see to it.
 */
export function newRoad(random: () => number): Road {
  const between = (low: number, high: number) => low + random() * (high - low);
  const pick = <T>(from: T[]) => from[Math.floor(random() * from.length)];
  const course: Road['course'] = [];
  const cards: Road['cards'] = [];

  /** Puts something on the road for them to meet at `x`. */
  const meet = (kind: HazardKind, x: number, leg: number) => {
    const { speed } = HAZARDS[kind];
    course.push([Math.round(x + (WAKE * speed) / (LEGS[leg].speed + speed)), kind]);
  };
  /** One of `kinds`, but never the same twice running, nor three running to jump or to duck under. */
  const before: HazardKind[] = [];
  const next = (kinds: HazardKind[]) => {
    const [a, b] = before.slice(-2);
    const fits = kinds.filter((kind) => kind !== b && !(b && isOverhead(a) === isOverhead(b) && isOverhead(kind) === isOverhead(b)));
    const kind = pick(fits.length > 0 ? fits : kinds);
    before.push(kind);
    return kind;
  };
  /** Which card hangs where is new each time too. */
  const others: CardKey[] = ['angel', 'shield', 'magi'];
  const card = () => others.splice(Math.floor(random() * others.length), 1)[0];

  // The desert. A few of the gaps are for a card instead: stones to walk into, then one card a push up and one two pushes up.
  const [, guards, herod] = LEGS.map((leg) => leg.at);
  const hung = [between(1100, 1900), between(3000, 3900), between(4900, 5900)];
  for (let x = between(750, 900); x < guards - 200; ) {
    const due = hung[0] <= x;
    if (due) {
      hung.shift();
      if (hung.length === 2) cards.push([x, 'stones', 10]);
      else if (hung.length === 1) cards.push([x + 130, card(), 172]);
      else cards.push([x + 170, 'stones', 218]);
      x += hung.length === 2 ? 200 : 520;
      continue;
    }
    meet(next(x < 1600 ? ['rock', 'thorns', 'arch'] : ['rock', 'thorns', 'arch', 'locusts', 'jars', 'tumbleweed']), x, 0);
    // The gaps close up as they go.
    const hurry = x / guards;
    x += between(320 - 60 * hurry, 460 - 110 * hurry);
  }

  // The guards. Roofs in three climbs, each from one low enough to reach from the road, with a place on each for a man to be met.
  const climbs: { top: number; meeting: boolean }[] = [];
  let sizes: number[];
  do sizes = [0, 1, 2].map(() => pick([2, 3, 4]));
  while (Math.abs(sizes[0] + sizes[1] + sizes[2] - 9) > 1);
  for (const size of sizes) {
    const middle = Math.round(between(114, 120));
    const tops = [62, middle];
    if (size === 3) tops.push(random() < 0.5 ? middle + 56 : Math.round(between(70, 96)));
    if (size === 4) tops.push(middle + 56, Math.round(between(70, 100)));
    const best = tops.indexOf(Math.max(...tops));
    climbs.push(...tops.map((top, i) => ({ top, meeting: i === best })));
  }
  const roofs: Road['roofs'] = [];
  const meetings: number[] = [];
  const first = 7360;
  const gaps = climbs.map(() => between(40, 72));
  const shares = climbs.map(() => between(0.8, 1.25));
  const wide = 10760 - first - gaps.slice(1).reduce((a, b) => a + b, 0);
  const whole = shares.reduce((a, b) => a + b, 0);
  let from = first;
  climbs.forEach(({ top, meeting }, i) => {
    const to = Math.round(from + (wide * shares[i]) / whole);
    roofs.push({ from, to, top });
    if (meeting) meetings.push(Math.round(from + (to - from) * 0.72));
    // Something on the high roofs with no one waiting, if there is the room to land before it and to be ready for the leap to the
    // next roof after it. Onto a low roof they may come by a jump from the road, with no time for more.
    else if (top > 100 && to - from > 260) {
      const roomy = to - from > 340;
      course.push([Math.round(between(from + 165, to - (roomy ? 170 : 90))), roomy ? pick<HazardKind>(['jars', 'rock', 'guard', 'locusts']) : 'locusts', top]);
    }
    from = Math.round(to + (gaps[i + 1] ?? 0));
  });
  const highest = roofs.reduce((a, b) => (b.top > a.top ? b : a));
  cards.push([highest.from + 110, 'stones', highest.top + 4]);

  // On the road under them. Nothing meets a man just where he comes down off the end of a roof, and what flies keeps under one.
  const start = guards + between(180, 230);
  cards.push([start + 10, 'stones', 100]);
  meet('rock', start, 1);
  for (let x = start + between(235, 320); x < herod - 110; x += between(235, 320)) {
    const landing = roofs.find(({ to }) => x > to - 10 && x < to + 175);
    if (landing) x = landing.to + 176;
    const over = roofs.find((r) => x > r.from + 60 && x < r.to - 60);
    const kinds: HazardKind[] = ['rock', 'guard', 'guard', 'jars', 'tumbleweed'];
    if (over || x < first - 200) kinds.push('locusts', 'locusts');
    if (x < herod - 110) meet(next(kinds), x, 1);
  }

  // Herod. A few more things on the road before he comes, then spear after spear.
  let x = herod + between(170, 220);
  cards.push([x + 10, 'stones', 100]);
  meet(pick(['rock', 'thorns']), x, 2);
  for (x += between(240, 290); x < 11520; x += between(240, 290)) meet(next(['rock', 'thorns', 'arch', 'locusts']), x, 2);
  const throws: Road['throws'] = [];
  /** How far they walk from his drawing back his arm to meeting the spear. */
  const { speed } = LEGS[2];
  const reach = WINDUP * speed + ((HEROD_AHEAD - 20) * speed) / (speed + HAZARDS.spears.speed);
  const single: number[] = [];
  for (x = Math.max(x, 11390 + reach); x < 14250; x += between(240, 275)) {
    const [a, b] = throws.slice(-2).map(([, volley]) => volley);
    const volley = throws.length > 0 && (a === b && a !== undefined ? !b : random() < 0.5);
    throws.push([Math.round(x - reach), volley]);
    if (!volley) single.push(x);
  }
  // The last two cards hang over single spears, to be caught in the same jump.
  cards.push([single[1] + 12, card(), 100], [single[Math.max(2, single.length - 2)] + 12, card(), 100]);

  return { course: course.sort(([a], [b]) => a - b), roofs, meetings, throws, cards: cards.map(([at, ...rest]) => [Math.round(at), ...rest]) };
}
