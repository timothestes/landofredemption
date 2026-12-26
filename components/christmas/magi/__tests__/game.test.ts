import { describe, expect, it } from 'vitest';
import { COURSE, HAZARDS, LEGS, LESSONS, NEW_AT, ROOFS, STEP, STONES, chasmWidth, duck, isGuard, isOverhead, legAt, manAt, newGame, playCard, press, release, step, throwStone, type CardKey, type Game, type Road } from '../game';
import { LEVELS, newRoad } from '../road';

/** A game set down at `dist` with `men` of the three. */
function gameAt(dist: number, men = 3): Game {
  const g = newGame(legAt(dist));
  g.dist = dist;
  g.men = g.men.slice(0, men);
  g.boosts = men - 1;
  return g;
}

/** Plays by a simple rule, with single jumps and ducks alone: when a danger at their own height is `lead` seconds away, jump it or duck under it. */
function play(g: Game, lead: number, { ducks = true, until = Infinity } = {}): Game {
  for (let t = 0; t < 90 && g.phase === 'walking' && g.dist < until; t += STEP) {
    let jump = false;
    let low = false;
    for (const h of g.hazards) {
      if (h.base > 0 ? Math.abs(h.base - g.y) > 4 : g.y > 90) continue;
      const { w, speed } = HAZARDS[h.kind];
      const closing = g.speed + (h.base ? 0 : speed);
      // They leave the ground close to the edge of a chasm.
      const away = h.kind === 'chasm' ? (h.x - chasmWidth(g.road) / 2 - g.dist) / closing + 0.13 : (h.x - g.dist) / closing;
      if (isOverhead(h.kind) && ducks) low ||= away < lead && away > -(w / 2 + 8) / Math.abs(closing);
      else if (away > 0 && away < lead) jump = jump || g.y - h.base < 20;
    }
    if (low !== g.duck) duck(g, low);
    if (jump && !low && g.grounded) press(g);
    else if (g.vy <= 0) release(g);
    step(g, STEP);
  }
  return g;
}

/** Walks one man alone over the roofs, jumping and ducking `lead` seconds ahead, with a friend waiting on one of them. Gives the heights he stood at. */
function climb(g: Game, lead: number): Set<number> {
  const { roofs } = g.road;
  g.fallen = [{ gift: 'myrrh', x: 0, y: 0, at: 0, meeting: null }];
  const climbed = new Set<number>();
  while (g.dist < LEGS[2].at && g.phase === 'walking') {
    const next = roofs.find((r) => r.from > g.dist);
    const edge = roofs.find((r) => g.y === r.top && g.dist > r.from && g.dist < r.to);
    const leap = edge ? edge.to - g.dist < 25 : next && next.top === 62 && next.from - g.dist < 60;
    const near = g.hazards.filter((h) => Math.abs(h.base - g.y) <= 20 && (h.x - g.dist) / g.speed < lead);
    const danger = near.some((h) => !isOverhead(h.kind) && h.x > g.dist);
    const low = near.some((h) => isOverhead(h.kind) && h.x > g.dist - 45);
    if (low !== g.duck) duck(g, low);
    if (!low && g.grounded && (leap || danger)) press(g);
    else if (g.vy <= 0) release(g);
    step(g, STEP);
    if (g.grounded && g.y > 0) climbed.add(g.y);
  }
  return climbed;
}

/** The same chances every time (mulberry32). */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('the three magi game', () => {
  // The spread of leads is how early or late a player can be and still get through.
  it.each([0.2, 0.22, 0.24, 0.26, 0.28, 0.3])('can be walked without losing a man, jumping %s s ahead', (lead) => {
    const g = play(newGame(), lead);
    expect(g.fallen).toEqual([]);
    expect(g.phase).toBe('arrived');
  });

  it.each([0, 1, 2])('cannot be walked without ducking, on stretch %i', (leg) => {
    const g = play(newGame(leg), 0.26, { ducks: false, until: LEGS[leg + 1]?.at });
    expect(g.fallen.length).toBeGreaterThan(0);
  });

  it.each(LEGS.map((leg) => leg.at))('can be walked by one man alone from %i', (at) => {
    expect(play(gameAt(at, 1), 0.26).phase).toBe('arrived');
  });

  it('loses one wise man at a time, and ends with the third', () => {
    const g = newGame();
    const counts = new Set<number>();
    for (let t = 0; t < 90 && g.phase === 'walking'; t += STEP) {
      step(g, STEP);
      counts.add(g.men.length);
    }
    expect([...counts]).toEqual([3, 2, 1, 0]);
    expect(g.fallen.map((f) => f.gift)).toEqual(['gold', 'frankincense', 'myrrh']);
  });

  it.each(['locusts', 'arch', 'spears'] as const)('%s catch men who stand or jump, and miss those who duck', (kind) => {
    for (const how of ['stand', 'jump', 'duck']) {
      const g = newGame();
      g.next = Infinity;
      g.hazards = [{ id: 1, kind, x: 130, pace: 0, base: 0 }];
      if (how === 'jump') press(g);
      if (how === 'duck') duck(g, true);
      for (let t = 0; t < 0.8; t += STEP) step(g, STEP);
      expect(g.men.length).toBe(how === 'duck' ? 3 : 2);
    }
  });

  it('is attacked from behind by the horsemen: they duck under the spears, and jump the arrows where they land', () => {
    const road = newRoad(seeded(3), 6);
    for (const [kind, safe] of [['backSpears', 'duck'], ['arrows', 'jump']] as const) {
      const [at] = road.course.find(([x, k]) => k === kind && x > road.horsemen.from + 900)!;
      for (const how of ['stand', 'jump', 'duck']) {
        const g = newGame(2, undefined, { ...road, course: [[at, kind]], throws: [] });
        while (g.dist < at - 0.26 * g.speed) step(g, STEP);
        if (how === 'jump') press(g);
        if (how === 'duck') duck(g, true);
        while (g.dist < at + 100) step(g, STEP);
        expect([kind, how, g.men.length]).toEqual([kind, how, how === safe ? 3 : 2]);
      }
    }
  });

  it('comes down at once when told to duck in the air, and ducks on landing', () => {
    const g = newGame();
    g.next = Infinity;
    press(g);
    for (let t = 0; t < 0.3; t += STEP) step(g, STEP);
    expect(g.y).toBeGreaterThan(80);
    duck(g, true);
    for (let t = 0; t < 0.22; t += STEP) step(g, STEP);
    expect(g.grounded).toBe(true);
    expect(g.trail[0].crouch).toBeGreaterThan(0);
  });

  describe('stones', () => {
    /** Throws one stone at what stands ahead, and gives the game a moment later. */
    function thrownAt(kind: Game['hazards'][number]['kind']) {
      const g = newGame();
      g.next = Infinity;
      g.stones = 1;
      g.hazards = [{ id: 1, kind, x: 260, pace: 0, base: 0 }];
      throwStone(g);
      for (let t = 0; t < 0.5; t += STEP) step(g, STEP);
      return g;
    }
    it.each(['jars', 'tumbleweed', 'guard', 'lowSpear', 'spears'] as const)('knock %s away', (kind) => {
      expect(thrownAt(kind).hazards).toEqual([]);
    });
    it.each(['rock', 'thorns', 'locusts', 'arch'] as const)('do nothing to %s', (kind) => {
      expect(thrownAt(kind).hazards.length).toBe(1);
    });
    it('run out', () => {
      const g = thrownAt('rock');
      throwStone(g);
      expect(g.stones).toBe(0);
      expect(g.flying).toEqual([]);
    });
    it('spoil the throw of Herod, and take his crown off', () => {
      const g = newGame(2);
      g.next = Infinity;
      g.safe = 99;
      g.stones = STONES;
      while (!g.herod?.windup || g.herod.ahead > 300) step(g, STEP);
      throwStone(g);
      for (let t = 0; t < 0.7; t += STEP) step(g, STEP);
      expect(g.herod.crown).toBe(false);
      expect(g.hazards).toEqual([]);
    });
  });

  it('has what moves already moving when it comes into sight, and met where the road says', () => {
    const g = newGame(1);
    const at = COURSE.find(([x, kind]) => x > LEGS[1].at && kind === 'guard')![0];
    const guard = () => g.hazards.find((h) => h.kind === 'guard')!;
    step(g, STEP);
    const from = guard().x;
    step(g, STEP);
    expect(guard().x).toBeLessThan(from);
    g.safe = 99;
    while (guard().x > g.dist) step(g, STEP);
    expect(Math.abs(g.dist - at)).toBeLessThan(5);
  });

  it('is thrown up by a dust devil, and loses no one to it', () => {
    const g = newGame();
    g.next = Infinity;
    g.hazards = [{ id: 1, kind: 'devil', x: 100, pace: 0, base: 0 }];
    let top = 0;
    for (let t = 0; t < 1.5; t += STEP) {
      step(g, STEP);
      top = Math.max(top, g.y);
    }
    expect(top).toBeGreaterThan(120);
    expect(g.men.length).toBe(3);
  });

  it('comes down where a robber aims only if he is still there to throw', () => {
    for (const there of [true, false]) {
      const g = newGame();
      g.next = Infinity;
      const pots = { id: 1, kind: 'fire' as const, x: 700, pace: 0, base: 0, by: 2 };
      g.hazards = there ? [pots, { id: 2, kind: 'robber', x: 950, pace: 0, base: 0 }] : [pots];
      while (g.dist < 720 && g.phase === 'walking') step(g, STEP);
      expect(g.men.length).toBe(there ? 2 : 3);
    }
  });

  it('takes a man who walks into a chasm, and sends the others over it', () => {
    const g = newGame();
    g.next = Infinity;
    g.hazards = [{ id: 1, kind: 'chasm', x: 300, pace: 0, base: 0 }];
    while (g.dist < 500) step(g, STEP);
    expect([g.men.length, g.fallen[0].pit]).toEqual([2, true]);
    const jumper = newGame();
    jumper.next = Infinity;
    jumper.men = jumper.men.slice(0, 1);
    jumper.hazards = [{ id: 1, kind: 'chasm', x: 300, pace: 0, base: 0 }];
    while (jumper.dist < 500) {
      if (jumper.grounded && jumper.dist > 222) press(jumper);
      step(jumper, STEP);
    }
    expect(jumper.men.length).toBe(1);
  });

  it('is helped by the shepherd for two stones, and by the camel until it runs off', () => {
    for (const who of ['shepherd', 'camel'] as const) {
      const g = newGame();
      g.next = Infinity;
      g.safe = 99;
      g.friends = [{ who, x: 60, met: null, stones: 2, slungAt: -1 }];
      g.hazards = Array.from({ length: 8 }, (_, id) => ({ id, kind: 'guard' as const, x: 500 + id * 260, pace: 0, base: 0 }));
      const [friend] = g.friends;
      const gone = new Set<number>();
      for (let t = 0; t < 14; t += STEP) {
        step(g, STEP);
        g.knocked.forEach((k) => gone.add(k.at));
      }
      expect(friend.met).not.toBeNull();
      if (who === 'shepherd') expect(gone.size).toBe(2);
      else expect(gone.size).toBeGreaterThan(4);
      // They are left behind, or have run off.
      expect(g.friends).toEqual([]);
    }
  });

  it('is met by guards who jump: they walk under one, and jump over the other once he has landed', () => {
    for (const men of [1, 3]) {
      for (const [kind, jump] of [['highGuard', false], ['highGuard', true], ['hopGuard', false], ['hopGuard', true]] as const) {
        for (const id of [1, 2, 3, 4]) {
          const g = gameAt(0, men);
          g.next = Infinity;
          const pace = HAZARDS[kind].speed / g.speed;
          g.hazards = [{ id, kind, x: 600 * (1 + pace), pace, base: 0 }];
          for (let t = 0; t < 3; t += STEP) {
            if (jump && g.dist >= 540 && g.dist < 543) press(g);
            step(g, STEP);
          }
          // Whoever does the wrong thing is hit.
          expect(g.men.length).toBe((kind === 'highGuard') === jump ? men - 1 : men);
        }
      }
    }
  });

  it('clears a guard with the quickest of taps', () => {
    const g = newGame();
    g.hazards = [{ id: 1, kind: 'guard', x: 80, pace: 55 / 245, base: 0 }];
    press(g);
    for (let t = 0; t < 1; t += STEP) {
      if (t > 0.05) release(g);
      step(g, STEP);
    }
    expect(g.men.length).toBe(3);
  });

  it.each([[1, 95], [2, 155], [3, 215]])('%i men can climb about %i high in one go', (men, height) => {
    const g = gameAt(0, men);
    g.next = Infinity;
    let top = 0;
    press(g);
    for (let t = 0; t < 1.6; t += STEP) {
      // Press again at the top of every rise.
      if (g.vy <= 0 && g.y > 60 && g.boosts > 0) press(g);
      step(g, STEP);
      top = Math.max(top, g.y);
    }
    expect(top).toBeGreaterThan(height - 10);
    expect(top).toBeLessThan(height);
    expect(g.boosts).toBe(men - 1);
  });

  it('moves every man smoothly through a triple jump, at any screen rate', () => {
    for (const rate of [60, 90, 120, 144]) {
      const g = newGame(1);
      Object.assign(g, { next: Infinity, dist: 100, cards: [] });
      press(g);
      const before: number[] = [0, 0, 0];
      for (let t = 0; t < 1.8; t += 1 / rate) {
        if (g.vy <= 0 && g.y > 60 && g.boosts > 0) press(g);
        for (let left = 1 / rate; left > 0; left -= STEP) step(g, Math.min(left, STEP));
        g.men.forEach(({ slot }, i) => {
          const { y } = manAt(g, slot);
          // No faster than the leap itself, with a little for the sinking under a push.
          expect(Math.abs(y - before[i])).toBeLessThan(960 / rate);
          before[i] = y;
        });
      }
    }
  });

  it('lands on a roof from above, passes under it from below, and falls off its end', () => {
    const [roof] = ROOFS;
    const under = gameAt(roof.from - 100);
    under.next = Infinity;
    for (let t = 0; t < 1; t += STEP) step(under, STEP);
    expect(under.y).toBe(0);

    const over = gameAt(roof.from - 60);
    over.next = Infinity;
    press(over);
    for (let t = 0; t < 1; t += STEP) step(over, STEP);
    expect(over.y).toBe(roof.top);
    while (over.dist < roof.to + 100) step(over, STEP);
    expect(over.y).toBe(0);
  });

  it('has a fallen wise man waiting on a roof, who one man alone can reach, and who then gives a boost', () => {
    const g = gameAt(LEGS[1].at - 20, 1);
    g.next = Infinity;
    g.fallen = [{ gift: 'gold', x: 0, y: 0, at: 0, meeting: null }];
    // Up on the awning, then up on the roof.
    for (const from of [ROOFS[0].from - 40, ROOFS[0].to - 30]) {
      while (g.dist < from) step(g, STEP);
      press(g);
      for (let t = 0; t < 0.75; t += STEP) step(g, STEP);
    }
    while (g.dist < ROOFS[1].to - 20) step(g, STEP);
    expect(g.men.map((m) => m.gift)).toEqual(['gold', 'gold']);
    expect(g.fallen).toEqual([]);
    expect(g.boosts).toBe(1);
  });

  it.each([0.22, 0.26, 0.3])('can be walked over the roofs by one man alone, jumping %s s ahead, and he finds a friend', (lead) => {
    const g = gameAt(LEGS[1].at - 20, 1);
    const climbed = climb(g, lead);
    expect(g.men.length).toBe(2);
    expect(Math.max(...climbed)).toBe(176);
  });

  describe('a new road', () => {
    const roads = Array.from({ length: 60 }, (_, seed) => newRoad(seeded(seed), 2 + (seed % (LEVELS.length - 1))));

    it('is never the same twice, and has all that the first one has', () => {
      expect(new Set(roads.map((road) => JSON.stringify(road))).size).toBe(roads.length);
      const kinds = (road: Road) => road.cards.map(([, card]) => card).sort();
      const first = newGame().road;
      for (const road of roads) {
        // Fewer stones than on the first, but every card there is.
        expect(new Set(kinds(road))).toEqual(new Set(kinds(first)));
        expect(road.cards.filter(([x]) => road.roofs.some((r) => r.cloud && x > r.from && x < r.to))).toHaveLength(3);
        // And one more where the horsemen come.
        expect(road.meetings).toHaveLength(first.meetings.length + (road.level > 3 ? 1 : 0));
        expect(road.roofs.at(-1)!.to).toBeLessThan(LEGS[2].at);
        expect(road.course.length).toBeGreaterThan(20);
        expect(road.course.filter(([x, k, base = 0]) => isGuard(k) && x > LEGS[1].at && base === 0).length).toBeGreaterThanOrEqual(2);
      }
    });

    it('can be walked to the house on single jumps alone, if they are well timed', () => {
      for (const road of roads) {
        // Stops at the first walk that arrives: each one plays the whole road.
        expect([0.2, 0.23, 0.26, 0.29].some((lead) => play(newGame(0, undefined, road), lead).phase === 'arrived')).toBe(true);
      }
    });

    it('has a friend on the roofs whom one man alone can reach', () => {
      for (const road of roads) {
        const g = newGame(1, undefined, road);
        g.men = g.men.slice(0, 1);
        g.boosts = 0;
        // Whoever fell behind waits at one of the roofs, and is met there.
        g.safe = 99;
        climb(g, 0.26);
        expect(g.met).not.toBeNull();
      }
    });

    it('has clouds that all three men can climb to, and two cannot', () => {
      for (const road of roads) {
        const [cloud] = road.roofs.filter((r) => r.cloud);
        for (const men of [2, 3]) {
          const g = newGame(0, undefined, road);
          Object.assign(g, { dist: cloud.from - 110 * road.pace, next: Infinity, men: g.men.slice(0, men), boosts: men - 1 });
          press(g);
          do {
            step(g, STEP);
            if (g.vy < 60 && g.boosts > 0) press(g);
          } while (!g.grounded);
          expect(g.y).toBe(men === 3 ? cloud.top : 0);
        }
      }
    });

    it('has everything that has come in by its level and nothing of the later ones, and gets faster', () => {
      for (const { level, course, friends } of roads) {
        const there = new Set<string>([...course.map(([, kind]) => (kind === 'highBoulder' ? 'boulder' : kind === 'hopGuard' ? 'highGuard' : kind)), ...friends.map(([, who]) => who)]);
        for (const [what, from] of Object.entries(NEW_AT)) if (what !== 'clouds' && (what !== 'highGuard' || from >= level)) expect([level, what, there.has(what)]).toEqual([level, what, from <= level]);
      }
      const chases = LEVELS.slice(1).map((_, i) => newRoad(seeded(1), i + 2));
      expect(chases.map(({ end }) => end)).toEqual([...new Set(chases.map(({ end }) => end))].sort((a, b) => a - b));
      expect(chases.map(({ horsemen }) => horsemen.count)).toEqual([0, 0, 1, 2, 2]);
      const paces = LEVELS.slice(1).map((_, i) => newRoad(seeded(1), i + 2).pace);
      expect(paces).toEqual([...new Set(paces)].sort());
    });

    it('has no lessons, and is kept when they try again from a later stretch', () => {
      const g = newGame(0, undefined, roads[0]);
      expect(Object.values(g.learned)).not.toContain(false);
      expect(newGame(1, g.learned, g.road).road).toBe(roads[0]);
    });
  });

  describe('cards', () => {
    /** A game with one card in hand and the road cleared. */
    function holding(card: CardKey, dist = 0, men = 3) {
      const g = gameAt(dist, men);
      g.next = Infinity;
      g.cards = [];
      g.hand = [{ id: 0, card }];
      return g;
    }
    const run = (g: Game, seconds: number) => {
      for (let t = 0; t < seconds; t += STEP) step(g, STEP);
    };

    it('are caught by a held jump, and missed from the road', () => {
      for (const jump of [false, true]) {
        const g = gameAt(0);
        g.next = Infinity;
        g.cards = [{ x: 85, bottom: 100, card: 'angel' }];
        if (jump) press(g);
        run(g, 0.7);
        expect(g.hand.map((c) => c.card)).toEqual(jump ? ['angel'] : []);
      }
    });

    it('Angel of the Lord discards the nearest guard, and stays in hand with no one to discard', () => {
      const g = holding('angel');
      playCard(g, 0);
      expect(g.hand.length).toBe(1);
      g.hazards = [400, 200].map((x, id) => ({ id, kind: 'guard' as const, x, pace: 0, base: 0 }));
      playCard(g, 0);
      expect(g.hazards.map((h) => h.x)).toEqual([400]);
      expect(g.hand).toEqual([]);
    });

    it('Angel of the Lord sends Herod off for four throws, and he comes back', () => {
      const g = holding('angel', LEGS[2].at + 300);
      run(g, 1.6);
      const { next } = g.herod!;
      playCard(g, 0);
      expect(g.herod!.next).toBe(next + 4);
      run(g, 0.9);
      expect(g.herod!.ahead).toBeGreaterThan(600);
      g.shield = 99;
      let thrown = false;
      for (let t = 0; t < 8; t += STEP) {
        step(g, STEP);
        thrown ||= g.hazards.length > 0;
      }
      expect(thrown).toBe(true);
    });

    it('Shield of Faith stops everything but a chasm', () => {
      for (const kind of ['lowSpear', 'guard', 'rock', 'lion', 'boulder', 'chasm'] as const) {
        const g = holding('shield');
        playCard(g, 0);
        g.hazards = [{ id: 1, kind, x: 80, pace: 0, base: 0 }];
        run(g, 1);
        expect(g.men.length).toBe(kind === 'chasm' ? 2 : 3);
      }
    });

    it('The Magi brings back a man who fell behind', () => {
      const g = holding('magi', 0, 2);
      playCard(g, 0);
      expect(g.hand.length).toBe(1);
      g.fallen = [{ gift: 'myrrh', x: 0, y: 0, at: 0, meeting: null }];
      playCard(g, 0);
      expect(g.men.map((m) => m.gift)).toEqual(['gold', 'frankincense', 'myrrh']);
    });

    it('Five Smooth Stones gives five to throw as soon as it is caught', () => {
      const g = holding('shield');
      g.cards = [{ x: 10, bottom: 0, card: 'stones' }];
      run(g, 0.1);
      expect(g.stones).toBe(STONES);
      expect(g.hand.length).toBe(1);
      expect(g.played?.card).toBe('stones');
    });
  });

  it('lays the gifts down by themselves at the house, one after the other', () => {
    const g = play(newGame(2), 0.26);
    expect(g.given).toEqual([]);
    const counts = new Set<number>();
    for (let t = 0; t < 3; t += STEP) {
      step(g, STEP);
      counts.add(g.given.length);
    }
    expect([...counts]).toEqual([0, 1, 2, 3]);
    expect(g.given).toEqual(['gold', 'frankincense', 'myrrh']);
  });

  describe('lessons', () => {
    it('ask for one new thing at a time, each with nothing else near', () => {
      const g = play(newGame(), 0.26, { until: LESSONS[2].x - 100 });
      expect(g.stones).toBe(STONES);
      expect(LESSONS.map((l) => l.skill)).toEqual(['jump', 'duck', 'throw', 'boost', 'boostTwice']);
      const early = play(newGame(), 0.26, { until: LESSONS[1].x - 500 });
      expect(early.hazards.filter((h) => h.x < LESSONS[1].x).every((h) => !isOverhead(h.kind))).toBe(true);
    });

    it('leave at least two seconds of empty road before each new thing, and never slow down', () => {
      for (const { x } of LESSONS) {
        const last = Math.max(0, ...COURSE.map(([at]) => at).filter((at) => at < x));
        expect((x - last) / LEGS[0].speed, `before ${x}`).toBeGreaterThan(2);
      }
      const g = newGame();
      const from = g.dist;
      for (let t = 0; t < 3; t += STEP) step(g, STEP);
      expect(g.dist - from).toBeCloseTo(3 * LEGS[0].speed, -1);
    });

    it('hang one card a single boost up and one two boosts up, in reach of a player who jumps in good time', () => {
      for (const [i, boosts] of [[3, 1], [4, 2]]) {
        for (const used of [boosts - 1, boosts]) {
          const g = gameAt(LESSONS[i].x - [190, 270][i - 3] + 20);
          const hung = g.cards.length;
          press(g);
          for (let n = 0, t = 0; t < 6 && g.dist < LESSONS[i].x + 40; t += STEP) {
            if (n < used && g.vy <= 0 && g.y > 60) {
              press(g);
              n += 1;
            }
            step(g, STEP);
          }
          expect(g.cards.length).toBe(used === boosts ? hung - 1 : hung);
        }
      }
    });
  });

  /** At the house, with this many men. */
  const atHouse = (men: number) => {
    const g = newGame(2);
    g.men = g.men.slice(0, men);
    play(g, 0.26);
    expect(g.phase).toBe('arrived');
    expect(g.men).toHaveLength(men);
    return g;
  };

  it('lets them jump at the house, for as long as it is held, and lay their gifts down all the same', () => {
    const g = atHouse(3);
    const tops = () => {
      const highest = [0, 0, 0];
      let jumps = 0;
      for (let t = 0; t < 2.6; t += STEP) {
        const was = g.grounded;
        step(g, STEP);
        if (was && !g.grounded) jumps += 1;
        highest.forEach((y, i) => (highest[i] = Math.max(y, manAt(g, i).y)));
      }
      return { highest, jumps };
    };
    press(g);
    const held = tops();
    expect(held.jumps).toBeGreaterThanOrEqual(3);
    for (const y of held.highest) expect(y).toBeGreaterThan(60);
    release(g);
    tops();
    expect(tops()).toEqual({ highest: [0, 0, 0], jumps: 0 });
    press(g);
    release(g);
    expect(tops().jumps).toBe(1);
    expect(g.given).toHaveLength(3);
  });

  it('gives them as many jumps at the house as there are men, and no more', () => {
    for (const men of [1, 2, 3]) {
      const g = atHouse(men);
      let ups = 0;
      for (let t = 0; t < 2; t += STEP) {
        if (t === 0 || (!g.grounded && g.vy <= 0 && g.y > 40)) {
          const was = g.vy;
          press(g);
          step(g, STEP);
          if (g.vy > was + 100) ups += 1;
        } else step(g, STEP);
        if (g.grounded && ups > 0) break;
      }
      expect(ups).toBe(men);
    }
  });

  it('has them all kneel at the house for as long as duck is held, but not in the air', () => {
    const g = atHouse(3);
    const wait = (s: number) => {
      for (let t = 0; t < s; t += STEP) step(g, STEP);
    };
    const down = () => [0, 1, 2].map((i) => manAt(g, i).crouch);
    wait(3);
    expect(down()).toEqual([0, 0, 0]);
    duck(g, true);
    wait(1);
    expect(down()).toEqual([1, 1, 1]);
    press(g);
    release(g);
    wait(0.3);
    expect(g.grounded).toBe(false);
    expect(g.crouch).toBe(0);
    wait(1);
    duck(g, true);
    wait(1);
    duck(g, false);
    wait(1);
    expect(down()).toEqual([0, 0, 0]);
  });

  it('leaves no one in the air if they jump just as they get to the house', () => {
    const g = play(newGame(2), 0.26, { until: 14560 });
    for (let t = 0; t < 7; t += STEP) {
      if (g.phase === 'walking' && g.grounded) press(g);
      if (g.phase === 'arrived') release(g);
      step(g, STEP);
    }
    expect(g.phase).toBe('arrived');
    for (const i of [0, 1, 2]) expect(manAt(g, i).y).toBe(0);
  });

  it('keeps no one in the air longer than the front man as they slow down before the house', () => {
    const g = play(newGame(2), 0.26, { until: 14500 });
    const aloft = [0, 0, 0];
    const longest = [0, 0, 0];
    let before = [0, 1, 2].map((i) => manAt(g, i).y);
    for (let t = 0; t < 6; t += STEP) {
      if (g.phase === 'walking' && g.grounded && g.air === 0) press(g);
      step(g, STEP);
      const now = [0, 1, 2].map((i) => manAt(g, i).y);
      now.forEach((y, i) => {
        aloft[i] = y > 0.5 ? aloft[i] + STEP : 0;
        longest[i] = Math.max(longest[i], aloft[i]);
        // Nor does anyone skip from one height to another.
        expect(Math.abs(y - before[i])).toBeLessThan(9);
      });
      before = now;
    }
    expect(g.phase).toBe('arrived');
    expect(longest[1]).toBeLessThan(longest[0] + 0.03);
    expect(longest[2]).toBeLessThan(longest[0] + 0.03);
  });
});
