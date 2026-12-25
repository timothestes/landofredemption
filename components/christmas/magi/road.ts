import { GRAVITY, HAZARDS, HEROD_AHEAD, LEGS, TOSS, WINDUP, chasmWidth, isOverhead, type CardKey, type HazardKind, type Road } from './game';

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
  const pace = 1.2 + 0.04 * more;
  const chasm = chasmWidth({ pace, level: more + 1 });
  /** How far apart two things are that they clear in one jump: the faster, the further. */
  const pair = (46 + 5 * more) * pace;
  /** The room there is between two things, which is a matter of time: they go further in a jump when they walk faster. */
  const room = (low: number, high: number) => (between(low, high - (high - low) * 0.12 * more) * pace) / 1.11;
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
    // A chasm starts where another thing would stand.
    if (kind === 'chasm') {
      meet(kind, x + chasm / 2);
      return x + chasm;
    }
    meet(kind, x);
    if (!['rock', 'thorns', 'jars', 'guard'].includes(kind) || random() > 0.6 + 0.08 * more) return x;
    // Now and then three rocks, closer together, but no more than two of the rest, who are taller or wider.
    if (kind === 'rock' && random() < 0.5) {
      for (const on of [0.7, 1.4]) meet(kind, x + on * pair);
      return x + 1.4 * pair;
    }
    meet(kind, x + pair);
    return x + pair;
  };
  /** One of `kinds`, but never the same twice running, nor three running to jump or to duck under. */
  const before: HazardKind[] = [];
  /** What is already on its way: a robber comes after the pots he throws. */
  const due: HazardKind[] = [];
  const next = (kinds: HazardKind[]) => {
    if (due.length > 0) {
      before.push(due[0]);
      return due.shift()!;
    }
    const [a, b] = before.slice(-2);
    const fits = kinds.filter((kind) => kind !== b && !(b && isOverhead(a) === isOverhead(b) && isOverhead(kind) === isOverhead(b)));
    const kind = pick(fits.length > 0 ? fits : kinds);
    if (kind === 'robber') {
      due.push(...(random() < 0.3 + 0.1 * more ? (['fire', 'robber'] as const) : (['robber'] as const)));
      before.push('fire');
      return 'fire';
    }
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
  const shuffled = <T>(from: T[]) => from.map((one) => [random(), one] as const).sort(([a], [b]) => a - b).map(([, one]) => one);
  const card = () => others.splice(Math.floor(random() * others.length), 1)[0];

  // The desert. Dust devils stand here and there, and one long row of clouds a triple jump up has the only cards there are before
  // the roofs: stones and two more. It passes over a good part of the desert, too.
  const [, guards, herod] = LEGS.map((leg) => leg.at);
  const devils = [between(1300, 1800), between(5400, 5700), between(6000, 6500)];
  // Every road has chasms and a robber in the desert, and boulders from the second on.
  const musts: [x: number, HazardKind][] = [[between(2000, 2500), 'robber'], [between(2900, 3700), 'chasm'], [between(5000, 5300), 'chasm']];
  if (level > 1) musts.unshift([between(1850, 1950), random() < 0.5 ? 'boulder' : 'highBoulder']);
  const loose: Road['loose'] = [];
  const clouds: Road['roofs'] = [];
  const hung = shuffled<CardKey>(['stones', card(), card()]);
  for (let i = 0, from = between(2500, 3300); i < 5; i++) {
    const to = from + between(230, 290);
    clouds.push({ from: Math.round(from), to: Math.round(to), top: CLOUDS + [0, 14, 28, 14, 0][i], cloud: true });
    if (i > 0 && i < 4) cards.push([(from + to) / 2, hung[i - 1], clouds[i].top + 4]);
    from = to + between(60, 90);
  }
  for (let x = between(600, 700); x < guards - 200; ) {
    // Nothing meets them where they come down from the clouds.
    if (x > clouds[4].to - 10 && x < clouds[4].to + 250) {
      x = clouds[4].to + 251;
      continue;
    }
    if (devils[0] <= x) {
      devils.shift();
      before.length = 0;
      meet('devil', x);
      // It throws them up along a row of single stones, and down onto thorns, unless they push off again or dive. Or they jump
      // over it and leave the stones.
      const speed = LEGS[0].speed * pace;
      for (const t of [0.24, 0.43, 0.62]) loose.push([Math.round(x - 20 + speed * t), Math.round(TOSS * t - (GRAVITY / 2) * t * t + 20)]);
      x += speed * ((2 * TOSS) / GRAVITY) - 20 - pair / 2;
      meet('thorns', x);
      meet('thorns', x + pair);
      x += pair + room(238, 280);
      continue;
    }
    const kinds: HazardKind[] = ['rock', 'thorns', 'arch'];
    if (x > 1200) kinds.push('locusts', 'jars', 'tumbleweed', 'lion', 'lion', 'robber', 'robber', 'chasm', 'chasm');
    if (x > 1200 && level > 1) kinds.push('boulder', 'highBoulder');
    // The last robber needs the room for all of it.
    const must = due.length === 0 && musts[0]?.[0] <= x ? musts.shift()![1] : null;
    const kind = next(must ? [must] : x > guards - 1000 ? kinds.filter((k) => k !== 'robber') : kinds);
    x = meetSome(kind, sooner(x));
    // The gaps close up as they go.
    const hurry = x / guards;
    x += room(238 - 18 * hurry, 300 - 50 * hurry);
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
  /** Under one of the high roofs, which have windows. */
  const inBuilding = (x: number) => roofs.some(({ from, to, top }) => top > 100 && x > from + 30 && x < to - 30);
  const start = guards + between(180, 230);
  meet('rock', start);
  for (let x = start + between(235, 320); x < herod - 110; x += room(206, 236)) {
    const landing = landingAt(x);
    if (landing) x = landing.to + clear(landing.top);
    const over = isUnder(x);
    const kinds: HazardKind[] = ['rock', 'guard', 'guard', 'guard', 'jars', 'tumbleweed'];
    if (level > 1) kinds.push(...Array<HazardKind>(level).fill('rider'));
    if (over || x < first - 200) kinds.push('locusts', 'locusts', 'locusts', 'lion', 'lion');
    if (x >= herod - 110) break;
    if (x < herod - 1300) kinds.push('robber', 'robber');
    if (level > 1) kinds.push('boulder');
    if (inBuilding(x)) kinds.push(...Array<HazardKind>(8).fill('trash'));
    if (![0, 50, 100, 150, 200].some((on) => landingAt(x + on) || inBuilding(x + on))) kinds.push(...Array<HazardKind>(6).fill('chasm'));
    const kind = next(kinds.includes('trash') && !course.some(([, k]) => k === 'trash') ? ['trash'] : kinds);
    if (!landingAt(sooner(x)) && (!over || isUnder(sooner(x)))) x = sooner(x);
    if (landingAt(x + pair)) meet(kind, x);
    else x = meetSome(kind, x);
  }

  // The low roofs are no way out: something stands on each with the room for it.
  roofs.forEach(({ from, to, top }, i) => {
    if (top > 100) return;
    const places: [number, HazardKind][] = [];
    // Where the leap from the roof before it comes down.
    const before = i > 0 ? roofs[i - 1] : { to: from, top: -70 };
    const lands = before.to + (0.33 + Math.sqrt((90 + before.top - top) / 750)) * LEGS[1].speed * pace;
    for (let at = Math.max(from + 150 * pace, lands + 45 * pace); at < to - 79 * pace; at += 8) {
      places.push([at, 'locusts']);
      if (at < to - 160 * pace) places.push([at, 'guard'], [at, 'jars'], [at, 'guard']);
    }
    if (places.length === 0) return;
    const [at, kind] = pick(places);
    course.push([Math.round(at), kind, top]);
  });

  // Herod. A few more things on the road before he comes, then spear after spear.
  let x = herod + between(170, 220);
  cards.push([x + 10, 'stones', 100]);
  meet(pick(['rock', 'thorns']), x);
  for (x += room(238, 268); x < 11520; x += room(238, 268)) {
    const kind = next(['rock', 'thorns', 'arch', 'lion', ...(level > 1 ? (['boulder', 'highBoulder'] as const) : [])]);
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
  // The last card hangs over a single spear, to be caught in the same jump.
  cards.push([single[1] + 12, card(), 100]);

  // The shepherd waits before the first of the guards. The camel is under the roofs, for those who keep to the road.
  const friends: Road['friends'] = [[guards - 120, 'shepherd']];
  if (level > 1) friends.push([pick(roofs.slice(2, 6)).to + 100, 'camel']);

  return { level, friends, loose, pace, course: course.sort(([a], [b]) => a - b), roofs: [...clouds, ...roofs], meetings, throws, cards: cards.map(([at, ...rest]) => [Math.round(at), ...rest]) };
}
