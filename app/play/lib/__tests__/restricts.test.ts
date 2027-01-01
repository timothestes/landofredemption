import { describe, expect, it } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { preventsInBattle, type LoggedAction } from '../preventNext';
import { activeRestricts, isSpared, restrictsIn, stopsPlaying, wordsFor } from '../restricts';
import type { TableCard } from '../tableCard';
import { tossNote } from '../tossNote';

const ME = '1';
const OPP = '2';

function card(id: string, name: string, ownerId: string, over: Partial<TableCard> = {}): TableCard {
  const c = CARDS.find((x) => x.name === name);
  if (!c) throw new Error(`No card "${name}"`);
  return { id, name, img: c.imgFile, ownerId, zone: /lost soul|site/i.test(c.type) ? 'land-of-bondage' : 'territory', type: c.type, alignment: c.alignment,
    specialAbility: c.specialAbility, brigade: c.brigade, strength: c.strength, toughness: c.toughness, identifier: c.identifier, reference: c.reference, cardClass: c.class, notes: '', ...over };
}

let nextId = 1n;
const did = (playerId: string, actionType: string, payload: object = {}): LoggedAction => ({
  id: nextId++, playerId: BigInt(playerId), actionType, payload: JSON.stringify(payload), timestamp: { microsSinceUnixEpoch: nextId * 10_000_000n },
});
const plays = (c: TableCard, from = 'territory') => did(c.ownerId, 'MOVE_CARD', { cardInstanceId: c.id, cardName: c.name, cardImgFile: c.img, from, to: 'battle' });

/** What each player is kept from: "1 searching Reserves (herodias)". `attacker` starts a battle. */
function see(cards: TableCard[], { attacker, log = [], phase = attacker ? 'battle' : 'preparation', hands = [5, 5] }: { attacker?: string; log?: LoggedAction[]; phase?: string; hands?: number[] } = {}) {
  const sizes = new Map([[ME, hands[0]], [OPP, hands[1]]]);
  const now = preventsInBattle(log, cards, attacker, sizes);
  const active = activeRestricts({ now, cards, actions: log, players: [ME, OPP], attackerId: attacker, phase });
  return active.flatMap((r) => r.players.map((p) => `${p} ${r.stop.do === 'search' ? r.stop.piles.map((pile) => wordsFor(r.stop, pile)).join(', ') : wordsFor(r.stop)} (${r.card.id})`)).sort();
}
/** `c` alone in battle, attacking or blocking a plain character. */
function inBattle(name: string, attacks: boolean, others: TableCard[] = []) {
  const c = card('x', name, ME, { zone: 'battle' });
  const foe = card('foe', attacks ? 'Saph (I)' : 'Adino, the Eznite', OPP, { zone: 'battle', specialAbility: '' });
  const order = attacks ? [c, foe] : [foe, c];
  return see([...order, ...others], { attacker: attacks ? ME : OPP, log: order.map((x) => plays(x)) });
}

it('reads these cards in the catalog', () => {
  const names = CARDS.filter((c) => restrictsIn(c.specialAbility).length > 0).map((c) => `${c.name}: ${restrictsIn(c.specialAbility).map((r) => wordsFor(r.stop)).join(', ')}`);
  expect([...new Set(names)].sort()).toMatchInlineSnapshot(`
    [
      "Adino, the Eznite: playing evil Dominants",
      "Alexander's Destroyers [T2C AB]: playing good Dominants",
      "Alexander's Destroyers: playing good Dominants",
      "Altar of Dagon (FoM): playing good Dominants",
      "Ark of the Covenant [2024 - Winner]: playing evil Dominants",
      "Caiaphas the Conspirator (GoC): playing good Dominants",
      "Covenant with Death (FooF): playing Enhancements",
      "Darius' Decree: playing good Enhancements",
      "Eldad: searching Reserves",
      "Epaphroditus (PC): playing evil Enhancements",
      "Glory of the Lord [2024 - Winner]: playing Enhancements, except on a lone priest",
      "Golden Calf (FoM): playing Enhancements",
      "Herodias (GoC): searching Reserves",
      "Hezekiah's Signet Ring [RR2]: searching decks",
      "Hezekiah's Signet Ring: searching decks",
      "High Priest Ananias (RoJ AB): playing good Enhancements of a brigade that is not in battle",
      "High Priest Ananias (RoJ): playing good Enhancements of a brigade that is not in battle",
      "Lost Soul "Complacent" [Zephaniah 1:12]: playing Dominants",
      "Lost Soul "Vindicated" [Job 13:18]: playing Dominants",
      "Mary of Bethany / Mary, the Attentive (GoC): playing evil Dominants",
      "Strict Sabbath (GoC): playing Enhancements",
      "The Cross (GoC UR+): playing Dominants",
      "The Cross (GoC): playing Dominants",
      "The Golden Lampstand [RR2]: playing evil Dominants",
      "The Lord's Army: playing evil Dominants",
      "The Ministering Spirit (GoC): playing evil Enhancements of a brigade that is not in battle",
      "The Patient Peers: playing evil Dominants",
      "Without Touching [T2C AB]: playing Enhancements",
      "Without Touching: playing Enhancements",
    ]
  `);
});

describe('from outside a battle', () => {
  const signet = card('ring', "Hezekiah's Signet Ring [RR2]", ME);
  it('Signet Ring keeps everybody from decks, discard piles and Reserves', () => {
    const piles = 'searching decks, searching discard piles, searching Reserves';
    expect(see([signet])).toEqual([`1 ${piles} (ring)`, `2 ${piles} (ring)`]);
  });
  it('not face down, in hand, or in a pile', () => {
    expect(see([{ ...signet, faceDown: true }])).toEqual([]);
    expect(see([{ ...signet, zone: 'hand' }])).toEqual([]);
    expect(see([{ ...signet, zone: 'discard' }])).toEqual([]);
  });
  it('Herodias restricts only opponents, and only with a Herod in play', () => {
    const herodias = card('h', 'Herodias (GoC)', ME);
    expect(see([herodias])).toEqual([]);
    expect(see([herodias, card('a', 'Herod Antipas (GoC)', ME)])).toEqual(['2 searching Reserves (h)']);
  });
  it('"unless" a character is in battle', () => {
    const calf = card('c', 'Golden Calf (FoM)', ME);
    expect(see([calf])).toEqual(['2 playing Enhancements (c)']);
    const foe = card('foe', 'Saph (I)', OPP, { zone: 'battle' });
    expect(see([calf, foe], { attacker: OPP, log: [plays(foe)] })).toEqual([]);
  });
  it('Complacent counts in the battle phase', () => {
    const soul = card('s', 'Lost Soul "Complacent" [Zephaniah 1:12]', ME);
    expect(see([soul])).toEqual([]);
    expect(see([soul], { phase: 'battle' })).toEqual(['1 playing Dominants (s)', '2 playing Dominants (s)']);
  });
  it('Lacking Prophecy goes by the size of each hand', () => {
    expect(see([card('l', 'Lacking Prophecy', ME)], { hands: [4, 5] })).toEqual(['2 playing Dominants (l)']);
  });
  it('the Artifact side of a Curse', () => {
    expect(see([card('p', "Peter's Curse (GoC)", ME)])).toEqual(['1 playing good Dominants (p)', '2 playing good Dominants (p)']);
    const progress = card('p', 'Prohibit Progress', ME);
    expect(see([progress])).toEqual([]);
    expect(see([progress, card('foe', 'Saph (I)', OPP, { zone: 'battle' })], { attacker: OPP })).toContain('1 playing good Dominants (p)');
  });
  it('a Hero that is not territory class does nothing in a Territory', () => {
    expect(see([card('a', "The Lord's Army", ME)])).toEqual([]);
  });
  it('Vindicated works for its rescuer until the end of their next turn', () => {
    const soul = card('v', 'Lost Soul "Vindicated" [Job 13:18]', ME, { zone: 'land-of-redemption' });
    const rescued = did(ME, 'RESCUE_LOST_SOUL', { cardInstanceId: 'v' });
    const end = (p: string) => did(p, 'END_TURN');
    const on = see([soul], { log: [rescued] });
    expect(on).toHaveLength(1);
    expect(on[0]).toMatch(/^1 playing .*Dominants \(v\)$/);
    expect(see([soul], { log: [rescued, end(ME), end(OPP)] })).toEqual(on);
    expect(see([soul], { log: [rescued, end(ME), end(OPP), end(ME)] })).toEqual([]);
    expect(see([{ ...soul, zone: 'land-of-bondage' }])).toEqual([]);
  });
});

describe('in battle', () => {
  const both = (what: string) => [`1 ${what} (x)`, `2 ${what} (x)`];
  it('one side of a two-sided card, and conditions on blocking and attacking', () => {
    expect(inBattle("The Lord's Army", true)).toEqual(both('playing evil Dominants'));
    expect(inBattle("Alexander's Destroyers", false)).toEqual(both('playing good Dominants'));
    expect(inBattle("Alexander's Destroyers", true)).toEqual([]);
    expect(inBattle('Foolish Shepherd', false)).toEqual(both('playing Dominants'));
    expect(inBattle('Eldad', true)).toEqual(both('searching Reserves'));
    expect(inBattle('Eldad', false)).toEqual([]);
  });
  it('Caiaphas needs a meek Lost Soul', () => {
    const name = 'Caiaphas the Conspirator (GoC)';
    expect(inBattle(name, false)).toEqual([]);
    expect(inBattle(name, false, [card('m', 'Lost Soul "Complacent" [Zephaniah 1:12]', ME, { isMeek: true, specialAbility: '' })])).toEqual(both('playing good Dominants'));
  });
  it('Strict Sabbath spares a player with a meek Lost Soul', () => {
    const pharisee = card('p', 'Saph (I)', ME, { zone: 'battle', specialAbility: '', identifier: 'Pharisee' });
    const foe = card('foe', 'Adino, the Eznite', OPP, { zone: 'battle', specialAbility: '' });
    const sabbath = card('x', 'Strict Sabbath (GoC)', ME, { zone: 'battle' });
    const soul = card('m', 'Lost Soul "Complacent" [Zephaniah 1:12]', ME, { isMeek: true, specialAbility: '' });
    expect(see([foe, pharisee, sabbath, soul], { attacker: OPP, log: [plays(foe), plays(pharisee), plays(sabbath, 'hand')] })).toEqual(['2 playing Enhancements (x)']);
  });
  it('a choice locks nothing', () => {
    expect(inBattle('Cherubim [Blake]', true)).toEqual([]);
    expect(inBattle('The Man of God', true)).toEqual([]);
    expect(inBattle('Emperor Domitian [EoT]', false)).toEqual([]);
  });
  it('lasts out the battle after its card has left, and no longer', () => {
    const c = card('x', "The Lord's Army", ME, { zone: 'discard' });
    const foe = card('foe', 'Saph (I)', OPP, { zone: 'battle', specialAbility: '' });
    const log = [plays(c), plays(foe), did(ME, 'MOVE_CARD', { cardInstanceId: 'x', cardName: c.name, cardImgFile: c.img, from: 'battle', to: 'discard' })];
    expect(see([c, foe], { attacker: ME, log })).toEqual(both('playing evil Dominants'));
    expect(see([c, { ...foe, zone: 'territory' }], { log: [...log, did(ME, 'BATTLE_END', { cards: [] })] })).toEqual([]);
  });
  it('stops while its card is negated', () => {
    const c = card('x', "Alexander's Destroyers", ME, { zone: 'battle' });
    const foe = card('foe', 'Adino, the Eznite', OPP, { zone: 'battle', specialAbility: 'Negate characters.' });
    expect(see([foe, c], { attacker: OPP, log: [plays(foe), plays(c)] })).toEqual([]);
  });
  it('never works on an Enhancement that is tossed, also before its toss is made', () => {
    const greek = card('7', 'Greek Scholars (Roots)', OPP, { zone: 'battle', specialAbility: '' });
    const touching = card('x', 'Without Touching', OPP, { zone: 'battle' });
    const play = (hero: string) => {
      const c = card('hero', hero, ME, { zone: 'battle' });
      const log = [plays(c), plays(greek), plays(touching, 'hand')];
      return { cards: [c, greek, touching], log };
    };
    const used = play('Adino, the Eznite');
    expect(see(used.cards, { attacker: ME, log: used.log })).toEqual(['1 playing Enhancements (x)', '2 playing Enhancements (x)']);
    const { cards: [jeremiah], log } = play('Jeremiah, Hope Bringer');
    expect(see([jeremiah, greek, touching], { attacker: ME, log })).toEqual([]);
    const toss = [did(ME, 'SET_NOTE', { cardInstanceId: 'x', note: tossNote(greek), previousNote: '' }), did(ME, 'MOVE_CARD', { cardInstanceId: 'x', cardName: touching.name, cardImgFile: touching.img, from: 'battle', to: 'discard' })];
    expect(see([jeremiah, greek, { ...touching, zone: 'discard' }], { attacker: ME, log: [...log, ...toss] })).toEqual([]);
  });
});

describe('Glory of the Lord, for the rest of the turn', () => {
  const NAME = 'Glory of the Lord [2024 - Winner]';
  const what = 'playing Enhancements, except on a lone priest (g)';
  const both = [`1 ${what}`, `2 ${what}`];
  const glory = (zone: string) => card('g', NAME, ME, { zone });
  const move = (from: string, to: string) => did(ME, 'MOVE_CARD', { cardInstanceId: 'g', cardName: NAME, cardImgFile: glory('hand').img, from, to });
  const end = () => did(ME, 'END_TURN');
  it('from when it is put down until the turn ends, also from the discard pile', () => {
    expect(see([glory('territory')], { log: [end(), move('hand', 'territory')] })).toEqual(both);
    const played = [end(), move('hand', 'territory'), move('territory', 'discard')];
    expect(see([glory('discard')], { log: played })).toEqual(both);
    expect(see([glory('discard')], { log: [end(), move('hand', 'battle'), move('battle', 'discard'), did(ME, 'BATTLE_END', { cards: [] })] })).toEqual(both);
    expect(see([glory('discard')], { log: [...played, end()] })).toEqual([]);
  });
  it('not when it is discarded from hand, or taken straight back', () => {
    expect(see([glory('discard')], { log: [move('hand', 'discard')] })).toEqual([]);
    expect(see([glory('hand')], { log: [move('hand', 'territory'), move('territory', 'hand')] })).toEqual([]);
  });
  it('locks territory class Enhancements outside a battle, even for a priest in a Territory', () => {
    const tc = card('t', 'Chastisement of the Lord (PoC)', ME, { zone: 'hand' });
    expect(tc.cardClass).toBe('Territory');
    const priest = card('p', 'Joshua the High Priest (PoC)', ME);
    const put = [move('hand', 'territory'), move('territory', 'discard')];
    const locked = (at: TableCard, log: LoggedAction[], attacker?: string) => {
      const cards = [glory('discard'), at, tc];
      const now = preventsInBattle(log, cards, attacker, new Map([[ME, 5], [OPP, 5]]));
      return activeRestricts({ now, cards, actions: log, players: [ME, OPP], attackerId: attacker, phase: 'discard' }).some((r) => stopsPlaying(r.stop, tc, now.table));
    };
    const fighting = { ...priest, zone: 'battle' };
    // Played in the Preparation Phase, with no battle yet.
    expect(locked(priest, [end(), ...put])).toBe(true);
    // Played in battle: free while the priest is alone there, locked once they are home.
    const battle = [end(), plays(fighting), ...put];
    expect(locked(fighting, battle, ME)).toBe(false);
    expect(locked(priest, [...battle, did(ME, 'BATTLE_END', { cards: ['p'] })])).toBe(true);
    // The next turn.
    expect(locked(priest, [...battle, did(ME, 'BATTLE_END', { cards: ['p'] }), end()])).toBe(false);
  });
  it('the older ones restrict nobody', () => {
    const old = card('g', 'Glory of the Lord (2020 Promo)', ME, { zone: 'discard' });
    expect(see([old], { log: [move('hand', 'territory'), move('territory', 'discard')] })).toEqual([]);
  });
  it('spares a priest who is alone in battle, and no one outside it', () => {
    const { stop } = restrictsIn(glory('discard').specialAbility)[0];
    const priest = card('p', 'Saph (I)', ME, { zone: 'battle', identifier: 'Israelite, high priest' });
    const other = card('o', 'Saph (I)', ME, { zone: 'battle', identifier: 'Philistine' });
    const foe = card('f', 'Saph (I)', OPP, { zone: 'battle' });
    const sabbath = (ownerId: string) => card('c', 'Strict Sabbath (GoC)', ownerId, { zone: 'hand' });
    const at = (battle: TableCard[], others: TableCard[] = []) => ({ battle, others });
    const alone = at([priest, foe]);
    expect(isSpared(stop, priest, alone)).toBe('yes');
    expect(stopsPlaying(stop, sabbath(ME), alone)).toBe(false);
    expect(stopsPlaying(stop, sabbath(OPP), alone)).toBe(true);
    expect(isSpared(stop, priest, at([priest, other]))).toBe('no');
    expect(stopsPlaying(stop, sabbath(ME), at([priest, other]))).toBe(true);
    expect(stopsPlaying(stop, sabbath(ME), at([], [{ ...priest, zone: 'territory' }]))).toBe(true);
  });
});

describe('which cards in hand are locked', () => {
  const table = { others: [], battle: [], left: [] } as never;
  const stops = (over: object, name: string) => stopsPlaying({ do: 'play', kind: 'Dominants', ...over }, card('c', name, ME), table);
  it('by kind and alignment', () => {
    expect(stops({ color: 'evil' }, 'Falling Away (Promo 2018)')).toBe(true);
    expect(stops({ color: 'good' }, 'Falling Away (Promo 2018)')).toBe(false);
    expect(stops({ color: 'good' }, 'Son of God [2026 - 1st Place]')).toBe(true);
    expect(stops({}, 'Saph (I)')).toBe(false);
  });
  it('by a brigade that is not in battle', () => {
    const withRed = { others: [], left: [], battle: [card('h', 'Saph (I)', OPP, { brigade: 'Red' })] } as never;
    const stop = { do: 'play', kind: 'Enhancements', brigadesInBattle: true } as const;
    const enhancement = (brigade: string) => card('c', 'Strict Sabbath (GoC)', ME, { brigade });
    expect(stopsPlaying(stop, enhancement('Blue'), withRed)).toBe(true);
    expect(stopsPlaying(stop, enhancement('Blue/Red'), withRed)).toBe(false);
    expect(stopsPlaying(stop, enhancement('Multi'), withRed)).toBe(false);
  });
});
