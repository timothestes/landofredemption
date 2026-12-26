import { GRAVITY, HAZARDS, HEROD_AHEAD, LEGS, NEW_AT, TOSS, WINDUP, chasmWidth, isOverhead, type CardKey, type HazardKind, type New, type Road } from './game';

/** The levels by name. The first has the one road they learn on; each of the rest makes a new road every time, and brings in something new (NEW_AT). */
export const LEVELS = ['The road to Bethlehem', 'Broken ground', 'Lion country', 'Robbers on the road', 'Falling rocks', 'Herod’s horsemen'];
/** High enough that it takes all three men, and a push from each of the two behind. */
const CLOUDS = 182;

/**
 * Makes a new road to Bethlehem for a `level` from the second on. Everything is placed by where they meet it,
 * and not by where it stands before it starts to move, so there is always time
 * to be back on their feet for the next thing. A man alone can walk every road, and
 * can climb the roofs to find a friend: the tests see to it.
 *
 * These are for players who know the game, so even the second level is a little harder than the
 * road they learned on. Each one after it is faster and has less room between one thing and the next.
 */
export function newRoad(random: () => number, level: number): Road {
  // From -1 on the second level to 5 on the last.
  const more = (level - 2) * 1.5 - 1;
  const has = (what: New) => NEW_AT[what] <= level;
  const pace = 1.2 + 0.04 * more;
  const chasm = chasmWidth({ pace, level });
  /** How far apart two things are that they clear in one jump: the faster, the further. */
  const pair = (46 + 5 * more) * pace;
  /** The same where a dust devil sets them down: wide enough to come down between the two. */
  const landing = Math.max(pair, 61 * pace);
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
  const fits = (kind: HazardKind) => {
    const [a, b] = before.slice(-2);
    return kind !== b && !(b && isOverhead(a) === isOverhead(b) && isOverhead(kind) === isOverhead(b));
  };
  const next = (kinds: HazardKind[]) => {
    if (due.length > 0) {
      before.push(due[0]);
      return due.shift()!;
    }
    const fitting = kinds.filter(fits);
    const kind = pick(fitting.length > 0 ? fitting : kinds);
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

  // The desert. Dust devils stand here and there from the third level on, and one long row of clouds a triple jump up has the only cards there are before
  // the roofs: stones and two more. It passes over a good part of the desert, too.
  const [, guards, herod] = LEGS.map((leg) => leg.at);
  const devils = has('devil') ? [between(1500, 1800), between(5400, 5700), between(6000, 6500)] : [];
  /** What there is where each of them sets the men down, never the same twice on one road. */
  const under = shuffled<HazardKind>(['thorns', 'chasm', 'guard', 'lion']);
  // What is new here comes early and often. What came in before it is met at least once.
  const wild: HazardKind[] = (['chasm', 'lion', 'robber', 'boulder', 'highBoulder', 'rider'] as const).filter((kind) => has(kind === 'highBoulder' ? 'boulder' : kind));
  const fresh = wild.filter((kind) => NEW_AT[kind === 'highBoulder' ? 'boulder' : (kind as New)] === level);
  const old = shuffled(wild.filter((kind) => !fresh.includes(kind)));
  const musts: [x: number, HazardKind][] = [
    ...[1200, 2100, 3000, 4600].slice(0, fresh.length * 4).map((x, i): [number, HazardKind] => [x, fresh[i % fresh.length]]),
    ...old.map((kind, i): [number, HazardKind] => [1300 + (3900 * i) / old.length, kind]),
  ].sort(([a], [b]) => a - b);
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
      // It throws them up along a row of single stones, and down onto whatever is there, unless they push off again or dive. Or they
      // jump over it and leave the stones.
      const speed = LEGS[0].speed * pace;
      for (const t of [0.24, 0.43, 0.62]) loose.push([Math.round(x - 20 + speed * t), Math.round(TOSS * t - (GRAVITY / 2) * t * t + 20)]);
      x += speed * ((2 * TOSS) / GRAVITY) - 20;
      const kind = under.shift()!;
      before.push(kind);
      if (kind === 'thorns') {
        meet(kind, x - landing / 2);
        x += landing / 2;
      }
      meet(kind, x);
      x += room(238, 280) + (kind === 'chasm' ? chasm / 2 : 0);
      continue;
    }
    const kinds: HazardKind[] = ['rock', 'thorns', 'arch'];
    if (x > 1200) kinds.push('locusts', 'jars', 'tumbleweed', ...wild, ...wild.filter((kind) => kind !== 'rider'), ...fresh, ...fresh);
    // The last robber needs the room for all of it.
    const must = due.length === 0 && musts[0]?.[0] <= x && fits(musts[0][1]) ? musts.shift()![1] : null;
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
  // Fewer and longer on the faster roads, to have the room for something on them.
  while (Math.abs(sizes[0] + sizes[1] + sizes[2] - (level > 3 ? 7.5 : 9)) > 1);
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
  const inBuilding = (x: number) => roofs.some(({ from, to, top }) => top > 100 && x > from + 60 && x < to - 60);
  // Three guards at least, and two horsemen where there are any.
  const watch: [x: number, HazardKind][] = [[7300, 'guard'], [7700, 'guard'], [8200, 'guard']];
  // They jump when they like, and only where there is no low roof over them.
  const jumpers: HazardKind[] = has('highGuard') ? ['highGuard', 'hopGuard'] : [];
  const roomToJump = (x: number) => !roofs.some(({ from, to, top }) => top < 100 && from < x + 80 && to > x - 36);
  if (has('rider')) watch.push([7700, 'rider'], [8500, 'rider']);
  watch.sort(([a], [b]) => a - b);
  const start = guards + between(180, 230);
  meet('rock', start);
  for (let x = start + between(235, 320); x < herod - 110; x += room(206, 236)) {
    const landing = landingAt(x);
    if (landing) x = landing.to + clear(landing.top);
    // The first window is made for, if it is not far off.
    const unseen = has('trash') && !course.some(([, k]) => k === 'trash');
    if (unseen && due.length === 0 && !inBuilding(x)) {
      const window = roofs.map(({ from }) => Math.max(from + 61, x)).find((at) => at < x + 300 && inBuilding(at) && !landingAt(at));
      if (window) x = window;
    }
    const over = isUnder(x);
    const kinds: HazardKind[] = ['rock', 'guard', 'guard', 'guard', 'jars', 'tumbleweed'];
    if (roomToJump(x)) kinds.push(...jumpers, ...jumpers, ...jumpers, ...jumpers);
    if (has('rider')) kinds.push(...Array<HazardKind>(3).fill('rider'));
    if (over || x < first - 200) kinds.push('locusts', 'locusts', 'locusts', ...(has('lion') ? (['lion', 'lion'] as const) : []));
    if (x >= herod - 110) break;
    if (has('robber') && x > 8000 && x < herod - 1300) kinds.push('robber');
    if (has('boulder')) kinds.push('boulder');
    if (has('trash') && inBuilding(x)) kinds.push(...Array<HazardKind>(3).fill('trash'));
    if (![0, 50, 100, 150, 200].some((on) => landingAt(x + on) || inBuilding(x + on))) kinds.push(...Array<HazardKind>(3).fill('chasm'));
    // The first of the guards who jump is waited for, if there is no room for him yet.
    const firstJump = jumpers.length === 0 || roomToJump(x) || x > 8300 || course.some(([, k]) => jumpers.includes(k));
    const turn = watch.findIndex(([from, k]) => from <= x && fits(k) && (k !== 'guard' || firstJump));
    let must = unseen && kinds.includes('trash') ? 'trash' : due.length === 0 && turn >= 0 ? watch.splice(turn, 1)[0][1] : null;
    if (must === 'guard' && jumpers.length > 0 && roomToJump(x)) must = pick(jumpers.filter(fits));
    // Where they can, nearly all of them jump.
    const kind = next(must ? [must] : roomToJump(x) && random() < 0.85 ? kinds.filter((k) => k !== 'guard') : kinds);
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

  // Herod. The higher the level, the longer he keeps it up. A few more things on the road before he comes, then spear after spear.
  let x = herod + between(170, 220);
  if (level < 5) cards.push([x + 10, 'stones', 100]);
  meet(pick(['rock', 'thorns']), x);
  for (x += room(238, 268); x < 11520; x += room(238, 268)) {
    const kind = next(['rock', 'thorns', 'arch', ...(has('lion') ? (['lion'] as const) : []), ...(has('boulder') ? (['boulder', 'highBoulder'] as const) : [])]);
    x = meetSome(kind, sooner(x));
  }
  const end = 15100 + 1300 * (level - 2);
  /** From the fourth level on his horsemen come up behind them, not quite halfway. Before they do there is a moment's rest, with a friend and some stones. */
  const horsemen = { from: Infinity, count: Math.min(2, Math.max(0, level - 3)) };
  const halfway = horsemen.count > 0 ? 11390 + 0.42 * (end - 11390) : Infinity;
  const throws: Road['throws'] = [];
  /** How far they walk from his drawing back his arm to meeting the spear. */
  const speed = LEGS[2].speed * pace;
  const reach = WINDUP * speed + ((HEROD_AHEAD - 20) * speed) / (speed + HAZARDS.spears.speed);
  const single: number[] = [];
  /** Whether each of the throws so far was one to duck under. */
  const ducks: boolean[] = [];
  /** How often the ground breaks up the jumping and ducking, and whether the last thing they met was one to duck under. */
  const rough = 0.45 + 0.04 * more;
  let ducked: boolean | null = null;
  let even = 0;
  for (x = Math.max(x, 11390 + reach); x < end - 250; x += room(238, 256)) {
    if (x > halfway && horsemen.from === Infinity) {
      x += 90 * pace;
      meetings.push(Math.round(x));
      cards.push([x + 150 * pace, 'stones', 100]);
      horsemen.from = Math.round(x - 690);
      x += 420 * pace;
      ducked = null;
      even = 0;
    }
    const [a, b] = ducks.slice(-2);
    const volley = ducks.length > 0 && (a === b && a !== undefined ? !b : random() < 0.5);
    if (ducked !== null && volley !== ducked) x -= 42 * pace;
    // Most of it comes from behind once they are there.
    const behind = horsemen.from < x && random() < 0.8;
    if (behind) meet(volley ? 'backSpears' : 'arrows', x);
    else throws.push([Math.round(x - reach), volley]);
    ducks.push(volley);
    if (!volley) single.push(x);
    ducked = volley;
    even += 1;
    // The second single spear has the card over it, and nothing else.
    const broken = random() < rough || even > 2;
    if (volley && broken) {
      // Up from the duck, and straight over something on the road.
      x += (176 - 4 * more) * pace;
      meet(pick(['rock', 'thorns']), x);
      ducked = false;
      even = 0;
    } else if (!volley && broken && single.length !== 2) {
      // One jump for the spear and a chasm under it, or for the spear and a rock behind it.
      const pit = !behind && random() < 0.55;
      meet(pit ? 'chasm' : 'rock', pit ? x : x + pair);
      x += pit ? chasm / 2 : pair;
      even = 0;
    }
    // And now and then something between two spears, so that they do not come in step.
    if (random() < rough / 2 && x < end - 600) {
      const low = !ducked && random() < 0.6;
      x += room(238, 256) - (low !== ducked ? 42 * pace : 0);
      if (low) meet('arch', x);
      else x = meetSome(pick(['rock', 'thorns', 'chasm']), x);
      ducked = low;
      even = 0;
    }
  }
  // The last card hangs over a single spear, to be caught in the same jump.
  cards.push([single[1] + 12, card(), 100]);

  // The shepherd waits before the first of the guards. The camel is under the roofs, for those who keep to the road.
  const friends: Road['friends'] = [[guards + 70, 'shepherd']];
  if (has('camel')) friends.push([pick(roofs.slice(2, 6)).to + 100, 'camel']);

  return { level, end, horsemen, friends, loose, pace, course: course.sort(([a], [b]) => a - b), roofs: [...clouds, ...roofs], meetings, throws, cards: cards.map(([at, ...rest]) => [Math.round(at), ...rest]) };
}
