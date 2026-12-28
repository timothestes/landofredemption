import { describe, expect, it } from 'vitest';
import type { BattleState, Player, Zone } from '../engine';
import { handOf } from '../engine';
import { quickMove } from '../ai';
import { createGame, playGame, soulsRescuedBy, type GameState } from '../game';
import { WORKED_GAME } from './workedGame';

const labels = (s: GameState) => s.decision?.options.map((o) => o.label) ?? [];
const card = (s: BattleState, name: string) => s.cards.find((c) => c.name === name)!;
const inZone = (s: GameState, owner: Player, zone: Zone) => s.cards.filter((c) => c.owner === owner && c.zone === zone);

function choose(state: GameState, ...picks: string[]): GameState {
  return picks.reduce((s, label) => {
    const i = labels(s).findIndex((o) => o.startsWith(label));
    if (i < 0) throw new Error(`"${label}" is not one of: ${labels(s).join(' | ')}`);
    return playGame(s, i);
  }, state);
}

type Table = Partial<Record<Exclude<Zone, 'battle' | 'redeemed'>, string[]>> & { rescued?: number };

/** The start of the K player's turn (after the draw), with the table as given. Everything else is at the bottom of the deck. */
function turnFor(k: Table, l: Table = {}, turn = 5): GameState {
  let s = createGame({ first: 1, seed: 3 });
  for (let n = 0; labels(s).at(-1) !== 'End the turn'; n++) {
    if (n > 60) throw new Error('never reached the end of the turn');
    s = playGame(s, s.decision!.options.length - 1);
  }
  s = structuredClone(s);
  s.game.turn = turn - 1;
  ([k, l] as const).forEach((table, i) => {
    const owner = i as Player;
    const mine = s.cards.filter((c) => c.owner === owner);
    for (const c of mine) Object.assign(c, { zone: 'deck', side: owner, equippedTo: undefined });
    const top: number[] = [];
    for (const zone of ['hand', 'territory', 'reserve', 'discard', 'bondage', 'pile', 'deck'] as const) {
      for (const name of table[zone] ?? []) {
        const c = mine.find((x) => x.name === name);
        if (!c) throw new Error(`No ${name}`);
        c.zone = zone;
        if (zone === 'deck') top.push(c.id);
      }
    }
    s.decks[owner] = [...top, ...mine.filter((c) => c.zone === 'deck' && !top.includes(c.id)).map((c) => c.id)];
  });
  // Rescued Lost Souls come from the other deck.
  const spare = s.cards.filter((c) => c.owner === 1 && c.zone === 'deck' && c.name.startsWith('Lost Soul'));
  for (const c of spare.slice(0, k.rescued ?? 0)) Object.assign(c, { zone: 'redeemed', side: 0 });
  for (const p of [0, 1] as const) s.decks[p] = s.decks[p].filter((id) => s.cards[id].zone === 'deck');
  return choose(s, 'End the turn');
}

const DRAWS = ["Pharaoh's Army", 'Ruthless', 'Consecration'];
const SOUL_L = 'Lost Soul [I Samuel 2:23]';

describe('setup', () => {
  it('deals 50-card decks and 6-card Reserves, and draws 8 besides Lost Souls', () => {
    const s = createGame({ first: 0, seed: 11 });
    for (const p of [0, 1] as const) {
      expect(s.cards.filter((c) => c.owner === p)).toHaveLength(56);
      expect(inZone(s, p, 'reserve')).toHaveLength(6);
      expect(inZone(s, p, 'hand')).toHaveLength(8);
      expect(inZone(s, p, 'hand').some((c) => c.name.startsWith('Lost Soul'))).toBe(false);
    }
  });

  it('plays the same game from the same seed', () => {
    expect(createGame({ seed: 5 })).toEqual(createGame({ seed: 5 }));
    expect(createGame({ seed: 5 }).decks).not.toEqual(createGame({ seed: 6 }).decks);
  });

  it('skips the draw on the first turn only', () => {
    let s = createGame({ first: 0, seed: 11 });
    expect(s.log.some((l) => l.includes('for the turn'))).toBe(false);
    while (s.active === 0) s = playGame(s, s.decision!.options.length - 1);
    expect(s.log).toContain('The L player draws 3 for the turn.');
  });
});

describe('a turn', () => {
  it('draws 3, putting Lost Souls in play and replacing them', () => {
    const s = turnFor({ deck: ["Pharaoh's Army", 'Lost Soul [Exodus 10:10]', 'Ruthless', 'Consecration'] });
    expect(handOf(s, 0).map((c) => c.name).sort()).toEqual([...DRAWS].sort());
    expect(card(s, 'Lost Soul [Exodus 10:10]').zone).toBe('bondage');
  });

  it('does not use a character’s ability when it is put in territory', () => {
    const s = choose(turnFor({ hand: ['Jonathan, the Devoted'], deck: DRAWS }), 'Put Jonathan');
    expect(card(s, 'Jonathan, the Devoted').zone).toBe('territory');
    expect(handOf(s, 0)).toHaveLength(3);
  });

  it('plays a Fortress and searches for a Hero', () => {
    const s = choose(turnFor({ hand: ["David's Tent"], deck: DRAWS }), "Play David's Tent", 'Take Hannah from deck');
    expect(card(s, 'Hannah').zone).toBe('hand');
  });

  it('keeps every Reserve closed in the first round', () => {
    const table = { hand: ["David's Tent"], reserve: ["David's Spies"], deck: DRAWS };
    const takes = (turn: number) => labels(choose(turnFor(table, {}, turn), "Play David's Tent")).filter((l) => l.endsWith('from Reserve'));
    expect(takes(2)).toEqual([]);
    expect(takes(3)).toEqual(["Take David's Spies from Reserve"]);
  });

  it('allows one territory class Enhancement, before or after the battle', () => {
    const start = turnFor({ hand: ['Bravery of David', "David's Prayer"], territory: ['Abigail'], deck: DRAWS });
    const s = choose(start, 'Play Bravery of David in territory', 'Topdeck');
    expect(card(s, 'Bravery of David').zone).toBe('discard');
    expect(labels(s).some((l) => l.includes("David's Prayer"))).toBe(false);
    expect(labels(choose(s, 'Go to battle', 'Do not attack')).some((l) => l.startsWith("Play David's Prayer"))).toBe(false);
    // Nobody in territory could use an evil one.
    expect(labels(turnFor({ hand: ['Divination'], territory: ['Abigail'], deck: DRAWS })).some((l) => l.includes('Divination'))).toBe(false);
  });

  it('equips weapons to warriors who have none, without using them', () => {
    const start = turnFor({ hand: ['Egyptian Spear', 'Egyptian Chariots'], territory: ['Egyptian Archer', 'Egyptian Soothsayers'], deck: DRAWS });
    expect(labels(start).filter((l) => l.startsWith('Equip'))).toEqual(['Equip Egyptian Chariots to Egyptian Archer', 'Equip Egyptian Spear to Egyptian Archer']);
    const s = choose(start, 'Equip Egyptian Spear');
    expect(card(s, 'Egyptian Spear')).toMatchObject({ zone: 'territory', equippedTo: card(s, 'Egyptian Archer').id });
    expect(labels(s).some((l) => l.startsWith('Equip'))).toBe(false);
  });

  it('activates one Artifact a turn, before the battle only', () => {
    const s = choose(turnFor({ hand: ["David's Harp"], pile: ['Covenant with David'], discard: ['Hannah'], deck: DRAWS }), 'Activate Covenant with David', 'Underdeck Hannah');
    expect(card(s, 'Covenant with David').zone).toBe('territory');
    expect(labels(s).some((l) => l.startsWith('Activate'))).toBe(false);
    expect(labels(s)).toContain("Put David's Harp face down in the Artifact pile");
    const after = turnFor({ hand: ["David's Harp"], territory: ['Covenant with David'], discard: ['Hannah'], deck: DRAWS });
    expect(labels(after)).toEqual(expect.arrayContaining(["Activate David's Harp", 'Reactivate Covenant with David']));
    expect(labels(choose(after, 'Go to battle')).some((l) => /ctivate/.test(l))).toBe(false);
    expect(card(choose(after, "Activate David's Harp"), 'Covenant with David').zone).toBe('pile');
  });

  it('underdecks a Curse to underdeck a good card in a territory', () => {
    const s = choose(turnFor({ hand: ["Pharaoh's Curse"], deck: DRAWS }, { territory: ['Moses, the Deliverer', 'Altar of Burnt Offering'] }), "Activate Pharaoh's Curse");
    expect(labels(s)).toEqual(["Underdeck Pharaoh's Curse to underdeck Moses, the Deliverer", 'Do nothing']);
    const done = choose(s, 'Underdeck');
    expect([card(done, "Pharaoh's Curse").zone, card(done, 'Moses, the Deliverer').zone]).toEqual(['deck', 'deck']);
  });

  it('treats an active Curse as neutral, so an evil card cannot be aimed at it', () => {
    const s = choose(
      turnFor({ hand: ["Samuel's Edict", 'Hannah'], deck: DRAWS }, { territory: ["Goliath's Curse", 'King Achish'], hand: ['Philistine Archer'], bondage: [SOUL_L] }),
      'Go to battle', 'Attack with Hannah', 'Do nothing', 'Do nothing', 'Block with Philistine Archer', "Play Samuel's Edict",
    );
    expect(labels(s)).toEqual(['Discard King Achish in territory', 'Discard Philistine Archer']);
  });

  it('makes the player get down to 8 cards', () => {
    const hand = ["David's Music", "David's Victory", 'Given to Israel', "Samuel's Edict", 'You Will Be Well', 'Counsel for the King'];
    const s = choose(turnFor({ hand, deck: DRAWS }), 'Go to battle');
    expect(labels(s)).not.toContain('End the turn');
    expect(labels(choose(s, "Discard David's Music"))).toContain('End the turn');
    // Putting a character down does it too.
    expect(labels(choose(s, "Put Pharaoh's Army"))).toContain('End the turn');
  });
});

describe('after the battle', () => {
  it('lets the player discard below 8 cards', () => {
    const s = choose(turnFor({ deck: DRAWS }), 'Go to battle', 'Discard Ruthless', 'Discard Consecration', "Discard Pharaoh's Army");
    expect(handOf(s, 0)).toHaveLength(0);
    expect(labels(s)).toEqual(['End the turn']);
  });

  it('marks a game that runs out of turns as a timeout', () => {
    let s = createGame({ seed: 124, turnLimit: 1 });
    while (s.decision) s = playGame(s, s.decision.options.length - 1);
    expect(s.game).toMatchObject({ stage: 'over', winner: 'tie', timeout: true });
  });
});

describe('Dominants in a whole game', () => {
  it('stay in play until their ability has ended', () => {
    const start = turnFor({ hand: ['Hannah'], deck: DRAWS }, { hand: ['Warrior Overtaken'], territory: ['Miriam'], bondage: [SOUL_L] });
    const s = choose(start, 'No Dominant', 'Put Hannah', 'Play Warrior Overtaken');
    expect(card(s, 'Warrior Overtaken').zone).toBe('played');
    const next = choose(s, 'Take Goliath');
    expect(card(next, 'Warrior Overtaken').zone).toBe('played');
    expect(card(choose(next, 'Discard Hannah'), 'Warrior Overtaken').zone).toBe('discard');
  });

  it('can be played by either player with no battle going on', () => {
    const s = choose(turnFor({ hand: ['Hannah'], deck: DRAWS }, { hand: ['Warrior Overtaken'], bondage: [SOUL_L] }), 'Play Warrior Overtaken', 'Take Goliath');
    // The Hero is still discarded, but there is no battle to add anyone to. Hannah was in hand.
    expect(card(s, 'Goliath, Fear Bringer').zone).toBe('hand');
    expect(s.decision?.player).toBe(0);
    const put = choose(turnFor({ hand: ['Hannah'], deck: DRAWS }, { hand: ['Warrior Overtaken'] }), 'No Dominant', 'Put Hannah', 'Play Warrior Overtaken', 'Do nothing');
    expect(card(put, 'Hannah').zone).toBe('discard');
  });

  it('are offered to the active player before the opponent', () => {
    const start = turnFor({ hand: ['Hannah', 'Son of God'], deck: DRAWS }, { hand: ['Warrior Overtaken'], bondage: [SOUL_L] });
    const s = choose(start, 'No Dominant', 'No Dominant', 'Put Hannah');
    expect(s.decision).toMatchObject({ kind: 'dominant', player: 0 });
    expect(choose(s, 'No Dominant').decision).toMatchObject({ kind: 'dominant', player: 1 });
  });

  it('do not put an Evil Character beside the attacker’s own Heroes', () => {
    const s = choose(
      turnFor({ hand: ['Abigail', 'Murderous Command', "Pharaoh's Officials"], territory: ['Hannah'], deck: DRAWS }, { territory: ['Miriam'], bondage: [SOUL_L] }),
      'No Dominant', 'Go to battle', 'Attack with Abigail', 'Do nothing', 'Play Murderous Command', 'Do nothing',
    );
    expect(labels(s)).toEqual(['Discard Hannah from territory', 'Discard Miriam from territory']);
  });

  it('win the game on the spot with Son of God', () => {
    const s = choose(turnFor({ hand: ['Son of God'], deck: DRAWS, rescued: 4 }, { bondage: [SOUL_L] }), 'Play Son of God');
    expect(s.game.winner).toBe(0);
    expect(s.decision).toBeUndefined();
    expect(soulsRescuedBy(s, 0)).toBe(5);
  });

  it('rescue two Lost Souls in one battle', () => {
    const s = choose(
      turnFor({ hand: ['Son of God', 'Abigail'], deck: DRAWS }, { bondage: [SOUL_L, 'Lost Soul [I Samuel 30:13]'] }),
      'No Dominant', 'Go to battle', 'Attack with Abigail', 'Do nothing', 'Play Son of God', 'Rescue', 'Do not block',
    );
    expect(soulsRescuedBy(s, 0)).toBe(2);
    expect(card(s, 'Abigail').zone).toBe('territory');
  });
});

describe('battles inside a game', () => {
  it('let the second player attack, and the first player give up the soul', () => {
    let s = turnFor({ bondage: ['Lost Soul [Exodus 10:10]'], deck: DRAWS }, { hand: ['Joshua, the Faithful'] });
    s = choose(s, 'Go to battle', 'End the turn');
    expect(s.active).toBe(1);
    s = choose(s, 'Go to battle', 'Attack with Joshua', 'Do nothing', 'Do not block');
    expect(card(s, 'Lost Soul [Exodus 10:10]')).toMatchObject({ zone: 'redeemed', side: 1 });
    expect(s.game.stage).toBe('discard');
  });

  it('can be fought with no Lost Soul to rescue', () => {
    const s = choose(turnFor({ hand: ['Company of Prophets'], deck: DRAWS }), 'Go to battle', 'Attack with Company of Prophets');
    // One can still turn up during the battle.
    expect(labels(s).some((l) => l.startsWith('Play Lost Soul'))).toBe(true);
    const won = choose(s, 'Play Lost Soul [I Samuel 2:23]', 'Do not block');
    expect(soulsRescuedBy(won, 0)).toBe(1);
  });

  it('negate only what a card did in the same phase', () => {
    const s = choose(
      turnFor({ hand: ["David's Tent", 'Abigail'], deck: [...DRAWS, 'Bravery of David'] }, { hand: ['Philistine Archer', 'Evade'], bondage: [SOUL_L] }),
      "Play David's Tent", 'Take Gad',
    );
    // The search shuffled the deck, so see what the Fortress draws in the battle.
    const before = handOf(s, 0).map((c) => c.id);
    const drew = choose(s, 'Go to battle', 'Attack with Abigail', 'Do nothing', 'Draw 1');
    const drawn = handOf(drew, 0).find((c) => !before.includes(c.id))!;
    const negated = choose(drew, 'Block with Philistine Archer', 'Play Evade', "Negate David's Tent");
    // Gad was taken before the battle, so he stays. The card drawn in this battle goes back.
    expect(card(negated, "Gad, David's Chosen").zone).toBe('hand');
    expect(negated.cards[drawn.id].zone).toBe('deck');
  });

  it('forget negates when the phase ends', () => {
    const s = choose(
      turnFor({ hand: ['David, Giant Slayer'], deck: DRAWS }, { territory: ['Goliath, Fear Bringer'], bondage: [SOUL_L] }),
      'Go to battle', 'Attack with David', 'Do nothing', 'Do not block',
    );
    expect(card(s, 'Goliath, Fear Bringer').negatedBy).toEqual([]);
  });
});

function checkTable(s: GameState) {
  for (const owner of [0, 1] as const) {
    const inDeck = inZone(s, owner, 'deck').map((c) => c.id).sort((a, b) => a - b);
    expect([...s.decks[owner]].sort((a, b) => a - b)).toEqual(inDeck);
    expect(handOf(s, owner).length).toBeLessThanOrEqual(16);
    expect(handOf(s, owner).some((c) => c.name.startsWith('Lost Soul'))).toBe(false);
    const active = inZone(s, owner, 'territory').filter((c) => /Harp|Altar|Covenant|Curse/.test(c.name));
    expect(active.length).toBeLessThanOrEqual(1);
  }
  for (const w of s.cards) {
    if (w.equippedTo === undefined || (w.zone !== 'territory' && w.zone !== 'battle')) continue;
    expect(s.cards[w.equippedTo].zone, `${w.name} is on ${s.cards[w.equippedTo].name}`).toBe(w.zone);
  }
}

function playOut(s: GameState, pick: (s: GameState) => number) {
  let moves = 0;
  while (s.decision) {
    expect(s.decision.options.length).toBeGreaterThan(0);
    s = playGame(s, pick(s));
    if (moves % 5 === 0) checkTable(s);
    if (s.phase === 'done') expect(s.cards.some((c) => c.zone === 'battle')).toBe(false);
    expect(++moves).toBeLessThan(5000);
  }
  expect(s.game.stage).toBe('over');
  expect(s.game.winner).toBeDefined();
  return s;
}

describe('whole games', () => {
  it('reach an end with random moves, whoever starts', () => {
    for (let seed = 1; seed <= 40; seed++) {
      let a = seed;
      const next = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
      playOut(createGame({ seed, first: (seed % 2) as Player }), (s) => Math.floor(next() * s.decision!.options.length));
    }
  }, 60_000);

  it('can be played through to five Lost Souls', () => {
    const s = choose(createGame({ seed: 124 }), ...WORKED_GAME);
    expect(s.game).toMatchObject({ winner: 1, turn: 9 });
    expect(s.game.timeout).toBeUndefined();
    expect([soulsRescuedBy(s, 0), soulsRescuedBy(s, 1)]).toEqual([3, 5]);
  });
});

describe('the log', () => {
  it('says how every battle ended', () => {
    const ENDS = / stops the attack\.| wins the battle|^Both sides are defeated|^Stalemate: | is protected from a Hero alone, /;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) {
      let r = seed;
      const random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      let s = createGame({ seed });
      let from = 0;
      while (s.decision) {
        if (s.decision.kind === 'attack') from = s.log.length;
        const before = s.game.stage;
        s = playGame(s, quickMove(s, random));
        if (before !== 'battle' || s.game.stage !== 'discard') continue;
        const ends = s.log.slice(from).filter((l) => ENDS.test(l));
        expect(ends, s.log.slice(from).join('\n')).toHaveLength(1);
        seen.add(ends[0].match(ENDS)![0]);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  }, 30000);
});
