import { HAZARDS, HEROD_AHEAD, LEGS, WINDUP, isOverhead, type CardKey, type HazardKind, type Road } from './game';

/** The hardest road. */
export const HARDEST = 6;
/** High enough that it takes all three men, and a push from each of the two behind. */
const CLOUDS = 182;

/**
 * Makes a new road to Bethlehem. Everything is placed by where they meet it,
 * and not by where it stands before it starts to move, so there is always time
 * to be back on their feet for the next thing. A man alone can walk every road, and
 * can climb the roofs to find a friend: the tests see to it.
 *
 * These are for players who know the game, so even the first `level` is a little harder than the
 * road they learned on. Each one after it is faster and has less room between one thing and the next.
 */
export function newRoad(random: () => number, level = 1): Road {
  const more = Math.min(level, HARDEST) - 1;
  const pace = 1.06 + 0.025 * more;
  /** The room there is between two things, which is a matter of time: they go further in a jump when they walk faster. */
  const room = (low: number, high: number) => (between(low, high - (high - low) * 0.12 * more) * pace) / 1.06;
  /** How much sooner a duck comes after a jump, or a jump after a duck, than two of the same: they need not wait to land and jump again. */
  const quicker = (42 + 3 * more) * pace;
  const between = (low: number, high: number) => low + random() * (high - low);
  const pick = <T>(from: T[]) => from[Math.floor(random() * from.length)];
  const course: Road['course'] = [];
  const cards: Road['cards'] = [];

  /** Puts something on the road for them to meet at `x`. */
  const meet = (kind: HazardKind, x: number) => {
    last = x;
    course.push([Math.round(x), kind]);
  };
  /** The same, now and then with another right behind it, to be cleared in the same jump. Gives where the last one is. */
  const meetSome = (kind: HazardKind, x: number) => {
    meet(kind, x);
    if (!['rock', 'thorns', 'jars', 'guard'].includes(kind) || random() > 0.5 + 0.09 * more) return x;
    meet(kind, x + 38);
    // Three rocks later on, but no more than two guards, who are taller.
    if (kind !== 'rock' || level < 3 || random() < 0.5) return x + 38;
    meet(kind, x + 72);
    return x + 72;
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
  /** Where the last thing on the road is met. */
  let last = 0;
  /** Where to put the last one chosen, if it was going to be at `x`: sooner if it is to duck under and the one before it to jump, or the other way round. */
  const sooner = (x: number) => {
    const [a, b] = before.slice(-2);
    return b !== undefined && isOverhead(a) !== isOverhead(b) ? Math.min(x, Math.max(x - quicker, last + 186 * pace)) : x;
  };
  /** Which card hangs where is new each time too. */
  const others: CardKey[] = ['angel', 'shield', 'magi'];
  const card = () => others.splice(Math.floor(random() * others.length), 1)[0];

  // The desert. A few of the gaps are for a card instead: stones to walk into, then one card a push up and one two pushes up.
  const [, guards, herod] = LEGS.map((leg) => leg.at);
  const hung = [between(1100, 1900), between(3000, 3900), between(4900, 5700)];
  // Dust devils stand here and there, and one row of clouds a triple jump up, with stones at the end of it.
  const devils = [between(2000, 2700), between(4600, 5000), between(6000, 6500)];
  const clouds: Road['roofs'] = [];
  for (let x = between(750, 900); x < guards - 200; ) {
    const due = hung[0] <= x;
    if (due) {
      hung.shift();
      before.length = 0;
      if (hung.length === 2) cards.push([x, 'stones', 10]);
      else if (hung.length === 1) cards.push([x + 130, card(), 172]);
      else cards.push([x + 170, 'stones', 218]);
      x += hung.length === 2 ? 200 : 520;
      if (hung.length !== 1) continue;
      for (let i = 0, from = x + 60; i < 3; i++) {
        const to = from + between(210, 270);
        clouds.push({ from: Math.round(from), to: Math.round(to), top: CLOUDS + i * 14, cloud: true });
        from = to + between(60, 85);
      }
      cards.push([clouds[2].from + 120, 'stones', clouds[2].top + 4]);
      hung[0] = Math.max(hung[0], clouds[2].to + 150);
      continue;
    }
    // Nothing meets them where they come down from the clouds.
    if (clouds.length > 0 && x > clouds[2].to - 10 && x < clouds[2].to + 230) {
      x = clouds[2].to + 231;
      continue;
    }
    if (devils[0] <= x) {
      devils.shift();
      before.length = 0;
      meet('devil', x);
      x += room(430, 470);
      continue;
    }
    const kinds: HazardKind[] = ['rock', 'thorns', 'arch'];
    if (x > 1600) kinds.push('locusts', 'jars', 'tumbleweed');
    if (x > 1600 && level > 1) kinds.push('lion', 'lion');
    const kind = next(kinds);
    x = meetSome(kind, sooner(x));
    // The gaps close up as they go.
    const hurry = x / guards;
    x += room(275 - 15 * hurry, 360 - 80 * hurry);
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
    else if (top > 100 && to - from > 235 * pace) {
      const roomy = to - from > 316 * pace;
      course.push([Math.round(between(from + 156 * pace, to - (roomy ? 160 : 79) * pace)), roomy ? pick<HazardKind>(['jars', 'rock', 'guard', 'locusts']) : 'locusts', top]);
    }
    from = Math.round(to + (gaps[i + 1] ?? 0));
  });
  const highest = roofs.reduce((a, b) => (b.top > a.top ? b : a));
  cards.push([highest.from + 110, 'stones', highest.top + 4]);

  // On the road under them. Nothing meets a man just where he comes down off the end of a roof, and what flies keeps under one.
  /** How far past the end of a roof they need: to drop from it, and to be ready again. */
  const clear = (top: number) => (Math.sqrt(top / 750) + 0.2) * LEGS[1].speed * pace;
  const landingAt = (x: number) => roofs.find(({ to, top }) => x > to - 10 && x < to + clear(top));
  const isUnder = (x: number) => roofs.some(({ from, to }) => x > from + 60 && x < to - 60);
  const start = guards + between(180, 230);
  cards.push([start + 10, 'stones', 100]);
  meet('rock', start);
  for (let x = start + between(235, 320); x < herod - 110; x += room(206, 236)) {
    const landing = landingAt(x);
    if (landing) x = landing.to + clear(landing.top);
    const over = isUnder(x);
    const kinds: HazardKind[] = ['rock', 'guard', 'guard', 'guard', 'guard', 'jars', 'jars', 'tumbleweed'];
    if (level > 2) kinds.push(...Array<HazardKind>(level - 1).fill('rider'));
    if (over || x < first - 200) kinds.push('locusts', 'locusts', 'locusts', ...(level > 1 ? (['lion', 'lion'] as const) : []));
    if (x >= herod - 110) break;
    const kind = next(kinds);
    if (!landingAt(sooner(x)) && (!over || isUnder(sooner(x)))) x = sooner(x);
    if (landingAt(x + 38)) meet(kind, x);
    else x = meetSome(kind, x);
  }

  // Herod. A few more things on the road before he comes, then spear after spear.
  let x = herod + between(170, 220);
  cards.push([x + 10, 'stones', 100]);
  meet(pick(['rock', 'thorns']), x);
  for (x += room(238, 268); x < 11520; x += room(238, 268)) {
    const kind = next(level > 1 ? ['rock', 'thorns', 'arch', 'lion'] : ['rock', 'thorns', 'arch', 'locusts']);
    x = meetSome(kind, sooner(x));
  }
  const throws: Road['throws'] = [];
  /** How far they walk from his drawing back his arm to meeting the spear. */
  const speed = LEGS[2].speed * pace;
  const reach = WINDUP * speed + ((HEROD_AHEAD - 20) * speed) / (speed + HAZARDS.spears.speed);
  const single: number[] = [];
  for (x = Math.max(x, 11390 + reach); x < 14250; x += room(238, 256)) {
    const [a, b] = throws.slice(-2).map(([, volley]) => volley);
    const volley = throws.length > 0 && (a === b && a !== undefined ? !b : random() < 0.5);
    if (throws.length > 0 && volley !== b) x -= 42 * pace;
    throws.push([Math.round(x - reach), volley]);
    if (!volley) single.push(x);
  }
  // The last two cards hang over single spears, to be caught in the same jump.
  cards.push([single[1] + 12, card(), 100], [single[Math.max(2, single.length - 2)] + 12, card(), 100]);

  // The shepherd waits before the first of the guards. The camel is under the roofs, for those who keep to the road.
  const friends: Road['friends'] = [[guards - 120, 'shepherd']];
  if (level > 1) friends.push([pick(roofs.slice(2, 6)).to + 100, 'camel']);

  return { level, friends, pace, course: course.sort(([a], [b]) => a - b), roofs: [...clouds, ...roofs], meetings, throws, cards: cards.map(([at, ...rest]) => [Math.round(at), ...rest]) };
}
