import { describe, expect, it } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { massEffectsOf } from '../massNegate';
import { liveLog, preventNextOf, preventsInBattle, resistsPrevent, type LoggedAction } from '../preventNext';
import { readConditions, readGroup } from '../conditions';
import { battleEffectOf, shortName } from '../lostSouls';
import type { TableCard } from '../tableCard';

const ATTACKER = '1';
const BLOCKER = '2';

const abilityOf = (name: string) => CARDS.find((c) => c.name === name)!.specialAbility;

/** A real card, on the table for `ownerId`. */
function card(id: string, name: string, ownerId: string, over: Partial<TableCard> = {}): TableCard {
  const c = CARDS.find((x) => x.name === name);
  if (!c) throw new Error(`No card "${name}"`);
  return { id, name, img: c.imgFile, ownerId, zone: 'battle', type: c.type, alignment: c.alignment, specialAbility: c.specialAbility,
    brigade: c.brigade, strength: c.strength, toughness: c.toughness, identifier: c.identifier, reference: c.reference, notes: '', ...over };
}
/** A made-up card with the text a test needs. */
const made = (id: string, type: string, ownerId: string, specialAbility = ''): TableCard => ({
  id, name: id, img: `${id}.jpg`, ownerId, zone: 'battle', type,
  alignment: /ge|hero/i.test(type) ? 'Good' : 'Evil', specialAbility, brigade: '', strength: '', toughness: '', identifier: '', reference: '', notes: '',
});

let nextId = 1n;
const act = (actionType: string, payload: object, at = 0, playerId = ATTACKER): LoggedAction => ({
  id: nextId++, playerId: BigInt(playerId), actionType, payload: JSON.stringify(payload), timestamp: { microsSinceUnixEpoch: BigInt(at) * 1_000_000n },
});
const enter = (c: TableCard, from = 'hand', at = 0) =>
  act('MOVE_CARDS_BATCH', { toZone: 'battle', cards: [{ name: c.name, img: c.img, from }] }, at);
const note = (c: TableCard, text: string, previousNote = '') =>
  act('SET_NOTE', { cardInstanceId: c.id, note: text, previousNote });
const undo = (...undone: LoggedAction[]) =>
  act('UNDO', { undone: undone.map((a) => ({ actionType: a.actionType, payload: a.payload })) });

const run = (actions: LoggedAction[], cards: TableCard[]) => preventsInBattle(actions, cards, ATTACKER);
const waitingIds = (actions: LoggedAction[], cards: TableCard[]) => run(actions, cards).waiting.map((w) => w.card.id);
const hitOn = (actions: LoggedAction[], cards: TableCard[], c: TableCard) => run(actions, cards).hits.get(c.id)?.result;

describe('preventNextOf', () => {
  it('reads who and what a card waits for', () => {
    expect(preventNextOf(abilityOf('Dathan, the Follower'))).toEqual({ color: 'good', enhancement: false, byOpponent: false, ifBlocking: false, sure: true });
    expect(preventNextOf(abilityOf('Saph (I)'))).toEqual({ color: null, enhancement: true, byOpponent: true, ifBlocking: false, sure: true });
    expect(preventNextOf(abilityOf('Bronze Cymbals'))).toMatchObject({ color: 'evil', enhancement: true, sure: true });
    expect(preventNextOf(abilityOf('Insincere Inquisitors (GoC)'))).toMatchObject({ color: 'good', ifBlocking: true, sure: true });
  });

  it('is unsure when the text has a choice or a condition', () => {
    for (const name of [
      "King's Daughter (Roots)", 'Naphtali, the Vocal', 'Death, the Ashen Rider', 'Order to Kill',
      'Zechariah, the Silent (GoC)', 'The Stars [RR2]', 'Emperor Domitian [EoT]',
    ]) expect(preventNextOf(abilityOf(name)), name).toMatchObject({ sure: false });
  });

  it('is sure of the top half of a card with a meek side', () => {
    expect(preventNextOf(abilityOf('Serug, the Branch / Serug, the Pruned (LoC)'))).toMatchObject({ enhancement: true, sure: true });
  });

  it('is not fooled by "the next" in another ability', () => {
    expect(preventNextOf(abilityOf('Egyptian Warden [IR]'))).toBeNull();
    expect(preventNextOf('')).toBeNull();
  });

  it('finds every card in the catalog that has the wording', () => {
    const missed = CARDS.filter((c) => /prevent[^.]*\bnext\b/i.test(c.specialAbility) && !preventNextOf(c.specialAbility));
    expect(missed.map((c) => c.name)).toEqual([]);
  });
});

describe('a card that prevents the next one and has a meek side', () => {
  it('waits on after it converts in battle, but not when it came in meek', () => {
    const serug = card('serug', 'Serug, the Branch / Serug, the Pruned (LoC)', ATTACKER);
    const meek = act('MEEK', { cardInstanceId: 'serug' });
    expect(waitingIds([enter(serug), meek], [{ ...serug, isMeek: true }])).toEqual(['serug']);
    expect(waitingIds([meek, enter(serug)], [{ ...serug, isMeek: true }])).toEqual([]);
  });
});

describe('resistsPrevent', () => {
  const evil = made('src', 'Evil Character', BLOCKER);
  const good = made('src', 'Hero', BLOCKER);
  const text = (ability: string) => made('x', 'GE', ATTACKER, ability);

  it('knows a plain "cannot be prevented" or "cannot be negated"', () => {
    expect(resistsPrevent(text('Draw 2. Cannot be prevented.'), evil)).toBe('yes');
    expect(resistsPrevent(text('Take an O.T. Hero. Cannot be negated.'), evil)).toBe('yes');
    expect(resistsPrevent(text('Draw 2. Cannot be interrupted, negated, or prevented.'), evil)).toBe('yes');
  });

  it('does not count "cannot be interrupted"', () => {
    expect(resistsPrevent(text('Draw 2. Cannot be interrupted.'), evil)).toBe('no');
    expect(resistsPrevent(text('Draw 2.'), evil)).toBe('no');
  });

  it('checks who it cannot be prevented by', () => {
    expect(resistsPrevent(text('Draw 2. Cannot be prevented by an evil card.'), evil)).toBe('yes');
    expect(resistsPrevent(text('Draw 2. Cannot be prevented by an evil card.'), good)).toBe('no');
    expect(resistsPrevent(text('Draw 2. Cannot be negated by a Philistine.'), evil)).toBe('no');
    expect(resistsPrevent(text('Draw 2. Cannot be negated by a Philistine.'), { ...evil, identifier: 'Philistine' })).toBe('yes');
    expect(resistsPrevent(text('Draw 2. Cannot be negated by a female.'), evil)).toBe('maybe');
  });

  it('leaves conditions, and text that covers part of the card, to the players', () => {
    expect(resistsPrevent(text('Draw 2. Cannot be negated if used by a meek Hero.'), evil)).toBe('maybe');
    expect(resistsPrevent(text('Draw 2. Cannot be negated. May band to a Hero.'), evil)).toBe('maybe');
    expect(resistsPrevent(text('Draw 2. Enhancements used by this card cannot be negated.'), evil)).toBe('no');
  });
});

describe('preventsInBattle', () => {
  const dathan = card('d', 'Dathan, the Follower', BLOCKER);
  const goodEnh = made('ge', 'GE', ATTACKER, 'Draw 2.');
  const goodEnh2 = made('ge2', 'GE', ATTACKER, 'Draw 1.');
  const evilEnh = made('ee', 'EE', BLOCKER, 'Discard a Hero.');
  const cannot = made('cbn', 'GE', ATTACKER, 'Draw 2. Cannot be negated.');
  const cards = [dathan, goodEnh, goodEnh2, evilEnh, cannot];

  it('waits, lands on the first card that fits, and is used up', () => {
    expect(waitingIds([enter(dathan)], cards)).toEqual(['d']);
    const log = [enter(dathan), enter(evilEnh), enter(goodEnh), enter(goodEnh2)];
    const { waiting, hits } = run(log, cards);
    expect(waiting).toEqual([]);
    expect([...hits]).toEqual([['ge', { result: 'stopped', word: 'PREVENTED', actionId: String(log[2].id) }]]);
  });

  it('is used up by a card that cannot be prevented', () => {
    const { waiting, hits } = run([enter(dathan), enter(cannot), enter(goodEnh)], cards);
    expect(waiting).toEqual([]);
    expect([...hits].map(([id, h]) => [id, h.result])).toEqual([['cbn', 'resisted']]);
  });

  it('ignores a Dominant: no stamp, and the prevent keeps waiting', () => {
    const sonOfGod = card('sog', CARDS.find((c) => c.type === 'Dominant' && c.alignment === 'Good')!.name, ATTACKER);
    const { waiting, hits } = run([enter(dathan), enter(sonOfGod), enter(goodEnh)], [...cards, sonOfGod]);
    expect(waiting).toEqual([]);
    expect([...hits.keys()]).toEqual(['ge']);
    expect(waitingIds([enter(dathan), enter(sonOfGod)], [...cards, sonOfGod])).toEqual(['d']);
  });

  it('keeps waiting after its own card leaves the battle', () => {
    const gone = { ...dathan, zone: 'discard' };
    const leave = act('MOVE_CARDS_BATCH', { toZone: 'discard', cards: [{ name: dathan.name, img: dathan.img, from: 'battle' }] }, 60);
    expect(hitOn([enter(dathan), leave, enter(goodEnh, 'hand', 61)], [gone, goodEnh], goodEnh)).toBe('stopped');
  });

  it('does nothing once its card is stamped "Negated"', () => {
    expect(waitingIds([enter(dathan), note(dathan, 'Negated')], [{ ...dathan, notes: 'Negated' }])).toEqual([]);
    expect(hitOn([enter(dathan), note(dathan, 'Negated'), enter(goodEnh)], cards, goodEnh)).toBeUndefined();
  });

  it('keeps the stamp when the preventing card is negated afterwards', () => {
    expect(hitOn([enter(dathan), enter(goodEnh), note(dathan, 'Negated')], cards, goodEnh)).toBe('stopped');
  });

  it('drops the stamp once the players set a note on the card', () => {
    expect(hitOn([enter(dathan), enter(goodEnh), note(goodEnh, '')], cards, goodEnh)).toBeUndefined();
  });

  it('forgets what Undo took back', () => {
    const play = enter(goodEnh);
    const log = [enter(dathan), play, undo(play)];
    expect(run(log, cards).hits.size).toBe(0);
    expect(waitingIds(log, cards)).toEqual(['d']);
  });

  it('forgets a card taken straight back to hand', () => {
    const back = act('MOVE_CARDS_BATCH', { toZone: 'hand', cards: [{ name: 'ge', img: 'ge.jpg', from: 'battle' }] }, 3);
    expect(waitingIds([enter(dathan), enter(goodEnh, 'hand', 1), back], cards)).toEqual(['d']);
  });

  it('knows which of two copies was dragged, when the log has its id', () => {
    const copies = ['one', 'two'].map((id) => ({ ...dathan, id }));
    const drag = (id: string) => act('MOVE_CARDS_BATCH', { toZone: 'battle', cards: [{ id, name: dathan.name, img: dathan.img, from: 'hand' }] });
    expect(waitingIds([drag('one')], copies)).toEqual(['one']);
    expect(waitingIds([drag('two')], copies)).toEqual(['two']);
  });

  it('starts over with the next battle', () => {
    expect(waitingIds([enter(dathan), act('BATTLE_END', {})], cards)).toEqual([]);
  });

  it('counts a character as a card played, but not cards that come in together', () => {
    const hero = made('h', 'Hero', ATTACKER);
    expect(hitOn([enter(dathan), enter(hero, 'territory')], [dathan, hero], hero)).toBe('stopped');
    const together = act('MOVE_CARDS_BATCH', { toZone: 'battle', cards: [dathan, hero].map((c) => ({ name: c.name, img: c.img, from: 'territory' })) });
    expect(hitOn([together], [dathan, hero], hero)).toBeUndefined();
  });

  it('a prevented card prevents nothing itself', () => {
    const cymbals = card('b', 'Bronze Cymbals', ATTACKER);
    const log = [enter(dathan), enter(cymbals), enter(evilEnh)];
    expect(hitOn(log, [dathan, cymbals, evilEnh], cymbals)).toBe('stopped');
    expect(hitOn(log, [dathan, cymbals, evilEnh], evilEnh)).toBeUndefined();
  });

  it('checks "by opponent" and "if blocking"', () => {
    const saph = card('s', 'Saph (I)', BLOCKER);
    expect(hitOn([enter(saph), enter(evilEnh)], [saph, evilEnh], evilEnh)).toBeUndefined();
    expect(hitOn([enter(saph), enter(goodEnh)], [saph, goodEnh], goodEnh)).toBe('stopped');
    const attacking = card('i', 'Insincere Inquisitors (GoC)', ATTACKER);
    expect(waitingIds([enter(attacking)], [attacking])).toEqual([]);
    expect(waitingIds([enter({ ...attacking, ownerId: BLOCKER })], [{ ...attacking, ownerId: BLOCKER }])).toEqual(['i']);
  });

  it('asks when the prevent, the card or another card leaves room for doubt', () => {
    const death = card('dr', 'Death, the Ashen Rider', BLOCKER);
    expect(hitOn([enter(death), enter(goodEnh)], [death, goodEnh], goodEnh)).toBe('maybe');
    const both = { ...made('both', 'GE/EE', ATTACKER, 'Draw 1.'), alignment: 'Neutral' };
    expect(hitOn([enter(dathan), enter(both)], [dathan, both], both)).toBe('maybe');
    const helper = made('hero', 'Hero', ATTACKER, 'Enhancements used by this Hero cannot be negated.');
    expect(hitOn([enter(helper), enter(dathan), enter(goodEnh)], [helper, dathan, goodEnh], goodEnh)).toBe('resisted');
  });
});

describe('massEffectsOf', () => {
  const read = (name: string) => massEffectsOf(abilityOf(name)).map((e) => `${e.sure ? '' : '? '}${e.verb} ${e.label}`);

  it('reads who a card stops', () => {
    expect(read('Hophni, the Profane')).toEqual(['negate Heroes']);
    expect(read('The Overseer')).toEqual(['negate Heroes']);
    expect(read('Hinds’ Feet (Roots)')).toEqual(['negate all other cards']);
    expect(read('Amazing Faith (GoC)')).toEqual(['negate evil cards']);
  });

  it('leaves out one kind of ability, one card, other places, and "negate and discard"', () => {
    for (const text of [
      'Negate band abilities.', 'Negate all protect abilities on Heroes and Fortresses.', 'Negate an evil card.', 'Negate up to X evil cards.',
      'Negate Lost Souls.', 'Negate neutral cards.', 'Negate characters in territories.', 'Negate and discard all Curses and evil Enhancements.',
      'Prevent the next evil Enhancement.', 'Cannot be negated.', 'Negate all enhancements currently in play except this one.',
    ]) expect(massEffectsOf(text), text).toEqual([]);
  });

  it('is unsure of a choice or a condition', () => {
    for (const text of ['You may convert this card to meek to negate evil cards.', 'If used by a female, negate characters.', 'If they do not, negate Heroes.', 'GE: Draw 1. EE: Negate Heroes.']) {
      expect(massEffectsOf(text)[0], text).toMatchObject({ sure: false });
    }
  });
});

describe('mass effects in battle', () => {
  const hophni = card('hop', 'Hophni, the Profane', BLOCKER);
  const hero = made('hero', 'Hero', ATTACKER, 'Draw 2.');
  const hero2 = made('hero2', 'Hero', ATTACKER, 'Draw 1.');
  const sturdy = made('sturdy', 'Hero', ATTACKER, 'Draw 1. Cannot be negated.');
  const faith = made('faith', 'GE', ATTACKER, 'Negate evil cards in battle.');
  const blank = made('blank', 'Hero', ATTACKER);
  const evilEnh = made('ee', 'EE', BLOCKER, 'Discard a Hero.');
  const cards = [hophni, hero, hero2, sturdy, faith, blank, evilEnh];
  const massIds = (log: LoggedAction[], on = cards) => run(log, on).mass.map((m) => m.card.id);
  const results = (log: LoggedAction[], on = cards) => Object.fromEntries([...run(log, on).hits].map(([id, h]) => [id, `${h.word} ${h.result}`]));

  it('"negate" hits the cards already there and the ones that follow, and is not used up', () => {
    const log = [enter(hero), enter(hophni), enter(evilEnh), enter(hero2)];
    expect(results(log)).toEqual({ hero: 'NEGATED stopped', hero2: 'NEGATED stopped' });
    expect(massIds(log)).toEqual(['hop']);
  });

  it('"prevent" hits only the ones that follow', () => {
    const wall = made('wall', 'Evil Character', BLOCKER, 'Prevent Heroes.');
    expect(results([enter(hero), enter(wall), enter(hero2)], [...cards, wall])).toEqual({ hero2: 'PREVENTED stopped' });
  });

  it('skips a card with no ability, a Dominant, and itself', () => {
    const sog = card('sog', CARDS.find((c) => c.type === 'Dominant' && c.alignment === 'Good')!.name, ATTACKER);
    const all = made('all', 'EE', BLOCKER, 'Negate all other cards in battle.');
    expect(results([enter(blank), enter(all), enter(sog)], [blank, all, sog])).toEqual({});
  });

  it('crumbles on a card that cannot be negated', () => {
    expect(results([enter(sturdy), enter(hophni)])).toEqual({ sturdy: 'NEGATED resisted' });
    expect(results([enter(hophni), enter(sturdy)])).toEqual({ sturdy: 'NEGATED resisted' });
  });

  it('"cannot be prevented" saves a card only from what was there before it', () => {
    const quick = made('quick', 'Hero', ATTACKER, 'Draw 1. Cannot be prevented.');
    expect(results([enter(hophni), enter(quick)], [hophni, quick])).toEqual({ quick: 'NEGATED resisted' });
    expect(results([enter(quick), enter(hophni)], [hophni, quick])).toEqual({ quick: 'NEGATED stopped' });
  });

  it('stops when its own card is negated, by another card or by a note', () => {
    // hero was there first, so it gets its ability back; hero2 came later, and its "Draw 1" was lost for good.
    expect(results([enter(hero), enter(hophni), enter(hero2), enter(faith)])).toEqual({ hop: 'NEGATED stopped', hero2: 'NEGATED stopped' });
    expect(massIds([enter(hero), enter(hophni), enter(faith)])).toEqual(['faith']);
    const noted = [enter(hero), enter(hophni), note(hophni, 'Negated')];
    expect(results(noted)).toEqual({});
    expect(massIds(noted)).toEqual([]);
  });

  it('a card it has negated negates nothing', () => {
    const angel = made('angel', 'Hero', ATTACKER, 'Negate Evil Characters.');
    expect(results([enter(hophni), enter(angel)], [hophni, angel])).toEqual({ angel: 'NEGATED stopped' });
    expect(results([enter(angel), enter(hophni)], [hophni, angel])).toEqual({ hop: 'NEGATED stopped' });
  });

  it('a card that gets its ability back uses it', () => {
    const angel = made('angel', 'Hero', ATTACKER, 'Negate evil Enhancements.');
    const log = [enter(evilEnh), enter(angel), enter(hophni)];
    expect(results(log, [evilEnh, angel, hophni])).toEqual({ angel: 'NEGATED stopped' });
    expect(results([...log, enter(faith)], [evilEnh, angel, hophni, faith])).toEqual({ ee: 'NEGATED stopped', hop: 'NEGATED stopped' });
  });

  it('lasts after its card leaves, unless the card says "while"', () => {
    const leave = (c: TableCard) => act('MOVE_CARDS_BATCH', { toZone: 'discard', cards: [{ name: c.name, img: c.img, from: 'battle' }] }, 60);
    expect(massIds([enter(hophni), leave(hophni)])).toEqual(['hop']);
    const overseer = card('over', 'The Overseer', BLOCKER);
    expect(massIds([enter(overseer)], [overseer])).toEqual(['over']);
    expect(massIds([enter(overseer), leave(overseer)], [overseer])).toEqual([]);
    expect(massIds([enter({ ...overseer, ownerId: ATTACKER })], [{ ...overseer, ownerId: ATTACKER }])).toEqual([]);
  });

  it('goes on for the rest of the battle when a Hero of the band is removed, wherever the Hero goes', () => {
    const negator = made('negator', 'Hero', ATTACKER, 'Negate Evil Characters.');
    const other = made('other', 'Hero', ATTACKER, 'Draw 1.');
    const [first, later] = ['first', 'later'].map((id) => made(id, 'Evil Character', BLOCKER, 'Discard a Hero.'));
    for (const to of ['discard', 'territory', 'deck', 'hand', 'banish', 'reserve']) {
      const leave = act('MOVE_CARD', { cardInstanceId: 'negator', from: 'battle', to }, 60);
      const cards = [{ ...negator, zone: to }, other, first, later];
      const log = [enter(negator), enter(other), enter(first), leave, enter(later, 'territory', 70)];
      expect(results(log, cards), to).toEqual({ first: 'NEGATED stopped', later: 'NEGATED stopped' });
      // The next battle starts without it.
      expect(results([...log, act('BATTLE_END', {}, 80), enter(later, 'territory', 90)], cards), to).toEqual({});
    }
  });

  it('"While equipped" works only with a weapon on', () => {
    const shammah = card('sham', 'Shammah, the Hararite', ATTACKER);
    const foe = made('foe', 'Evil Character', BLOCKER, 'Draw 1.');
    const sword = { ...made('sword', 'GE', ATTACKER), cardClass: 'Weapon' };
    const on = { ...sword, equippedTo: 'sham' };
    expect(massIds([enter(shammah), enter(foe)], [shammah, foe])).toEqual([]);
    expect(massIds([enter(shammah), enter(foe), enter(sword)], [shammah, foe, sword])).toEqual([]);
    const log = [enter(shammah), enter(foe), enter(on)];
    expect(massIds(log, [shammah, foe, on])).toEqual(['sham']);
    expect(results(log, [shammah, foe, on])).toEqual({ foe: 'NEGATED stopped' });
    // Something else attached to it, like a placed Enhancement, is no weapon.
    const placed = { ...on, cardClass: '' };
    expect(massIds([enter(shammah), enter(placed)], [shammah, placed])).toEqual([]);
  });

  it('Joab starts waiting when he gets his weapon', () => {
    const joab = card('joab', 'Joab, the General', ATTACKER);
    const sword = { ...made('sword', 'GE', ATTACKER), cardClass: 'Weapon', equippedTo: 'joab' };
    const first = made('first', 'EE', BLOCKER, 'Draw 1.');
    const on = [joab, sword, first];
    expect(waitingIds([enter(joab), enter(first)], on)).toEqual([]);
    expect(waitingIds([enter(joab), enter(first), enter(sword)], on)).toEqual(['joab']);
    expect(results([enter(joab), enter(sword), enter(first)], on)).toEqual({ first: 'PREVENTED stopped' });
  });

  it('Benaiah works while alone, and cannot be negated with a weapon on', () => {
    const benaiah = card('ben', 'Benaiah, Lion Slayer', ATTACKER);
    const foe = made('foe', 'Evil Character', BLOCKER, 'Draw 1.');
    const sword = { ...made('sword', 'GE', ATTACKER), cardClass: 'Weapon', equippedTo: 'ben' };
    expect(results([enter(benaiah), enter(foe)], [benaiah, foe])).toEqual({ foe: 'NEGATED stopped' });
    expect(massIds([enter(benaiah), enter(hero)], [benaiah, hero])).toEqual([]);
    expect(results([enter(benaiah), enter(hero), enter(hophni)], [benaiah, hero, hophni])).toMatchObject({ ben: 'NEGATED stopped' });
    expect(results([enter(benaiah), enter(hero), enter(sword), enter(hophni)], [benaiah, hero, sword, hophni])).toMatchObject({ ben: 'NEGATED resisted' });
  });

  it('leaves a card alone once the players set a note on it', () => {
    expect(results([enter(hophni), enter(hero), note(hero, ''), enter(evilEnh)])).toEqual({});
  });

  it('checks testament, brigade, exceptions and numbers', () => {
    const at = (text: string, over: Partial<TableCard>) => {
      const source = made('src', 'Evil Character', BLOCKER, text);
      const target = { ...hero, ...over };
      return hitOn([enter(target), enter(source)], [source, target], target);
    };
    expect(at('Negate N.T. cards in battle.', { reference: 'Acts 2:1' })).toBe('stopped');
    expect(at('Negate N.T. cards in battle.', { reference: 'Genesis 2:1' })).toBeUndefined();
    expect(at('Negate all special abilities on Red brigade Heroes.', { brigade: 'Red' })).toBe('stopped');
    expect(at('Negate all special abilities on Red brigade Heroes.', { brigade: 'Blue' })).toBeUndefined();
    expect(at('Negate characters (except Romans).', { identifier: 'Roman' })).toBeUndefined();
    expect(at('Negate characters (except Romans).', { identifier: 'Greek' })).toBe('stopped');
    expect(at('Negate Heroes with toughness 5 or less.', { toughness: '6' })).toBeUndefined();
    expect(at('Negate Heroes with toughness 5 or less.', { toughness: '5' })).toBe('stopped');
    expect(at('Negate Heroes with toughness X or less.', { toughness: '5' })).toBe('maybe');
  });
});

describe('conditions', () => {
  const foe = (id: string, over: Partial<TableCard> = {}) => ({ ...made(id, 'Evil Character', BLOCKER, 'Draw 1.'), ...over });
  const move = (c: TableCard, from: string, to: string) => act('MOVE_CARD', { cardInstanceId: c.id, cardName: c.name, cardImgFile: c.img, from, to });
  const badges = (log: LoggedAction[], cards: TableCard[]) =>
    run(log, cards).mass.map((m) => `${m.card.id} ${m.effect.sure ? 'yes' : 'maybe'}`);
  const results = (log: LoggedAction[], cards: TableCard[]) =>
    Object.fromEntries([...run(log, cards).hits].map(([id, h]) => [id, `${h.word} ${h.result}`]));

  it('leaves what it cannot read to the players', () => {
    for (const text of ['If they do not,', 'if used by a female', 'if used by a taunting character', 'if an occupied Site is in play', 'if X is 4 or greater']) {
      expect(readConditions(text), text).toBeNull();
    }
    expect(readGroup('dual icon character')).toBeNull();
  });

  it('tells a name from a kind of card', () => {
    expect(readGroup('Red Dragon')).toEqual({ match: [{ names: ['Red Dragon'] }] });
    expect(readGroup('King Saul')).toEqual({ match: [{ names: ['King Saul'] }] });
    expect(readGroup('High Priest')).toEqual({ match: [{ traits: ['high priest'] }] });
    expect(readGroup('Daniel')).toEqual({ match: [{ names: ['Daniel'] }] });
    expect(readGroup('Daniel Hero')).toEqual({ match: [{ types: ['Hero'], books: ['Daniel'] }] });
  });

  it('Martyred Prophets works once a second martyr is in battle, and only on cards after that', () => {
    const prophets = card('mp', 'Martyred Prophets', ATTACKER);
    const second = card('bm', 'Justin Martyr (RoJ)', ATTACKER);
    const [early, late] = [foe('early'), foe('late')];
    const cards = [prophets, second, early, late];
    expect(badges([enter(prophets)], cards)).toEqual([]);
    const log = [enter(prophets), enter(early), enter(second), enter(late)];
    expect(badges(log, cards)).toEqual(['mp yes']);
    expect(results(log, cards)).toEqual({ late: 'PREVENTED stopped' });
    // And stops again when one goes back to deck, which the log puts in its own way.
    const back = act('MOVE_TO_TOP_OF_DECK', { cardInstanceId: 'bm', cardName: second.name, cardImgFile: second.img });
    expect(badges([...log.slice(0, 3), back], [prophets, { ...second, zone: 'deck' }, early])).toEqual([]);
  });

  it('Spirit of False Wisdom cannot be prevented or negated once there are two Heroes, which are never its own', () => {
    const gate = card('gate', 'Gate Guardians', ATTACKER);
    const noah = { ...card('noah', 'Noah, the Righteous / Noah (Rest and Comfort) (LoC)', ATTACKER), zone: 'territory' };
    const second = made('second', 'Hero', ATTACKER);
    const spirit = card('spirit', 'Spirit of False Wisdom', BLOCKER);
    expect(results([enter(gate), enter(spirit)], [gate, noah, spirit])).toEqual({ spirit: 'PREVENTED stopped' });
    expect(results([enter(gate), enter(second), enter(spirit)], [gate, noah, second, spirit])).toEqual({ spirit: 'PREVENTED resisted' });
  });

  it('takes only "While Hero is in battle" to be about your own Hero', () => {
    expect(readConditions('While Hero is in battle')).toMatchObject([{ whose: 'mine' }]);
    for (const text of ['if more than one Hero is in battle', 'while no Hero is in battle', 'while a Hero is in battle']) {
      expect(readConditions(text), text).toMatchObject([{ whose: 'any' }]);
    }
  });

  it('counts what a player controls, but nothing face down', () => {
    const gate = card('gate', 'Gate Guardians', ATTACKER);
    const noah = { ...card('noah', 'Noah, the Righteous / Noah (Rest and Comfort) (LoC)', ATTACKER), zone: 'territory' };
    expect(badges([enter(gate)], [gate])).toEqual([]);
    expect(badges([enter(gate)], [gate, noah])).toEqual(['gate yes']);
    expect(badges([enter(gate)], [gate, { ...noah, ownerId: BLOCKER }])).toEqual([]);
    expect(badges([enter(gate)], [gate, { ...noah, faceDown: true }])).toEqual([]);
    expect(badges([enter(gate)], [gate, { ...noah, zone: 'hand' }])).toEqual([]);
  });

  it('"If used by" goes by who is there to use it', () => {
    const fear = card('fear', 'Bringing Fear', BLOCKER);
    const philistine = foe('phil', { identifier: 'Philistine' });
    const greek = foe('greek', { identifier: 'Greek' });
    const hero = made('hero', 'Hero', ATTACKER, 'Draw 2.');
    const cards = [fear, philistine, greek, hero];
    expect(results([enter(hero), enter(philistine), enter(fear)], cards)).toMatchObject({ hero: 'NEGATED stopped' });
    expect(results([enter(hero), enter(greek), enter(fear)], cards)).toEqual({});
    // In a mixed band the table does not know which of them used it.
    expect(results([enter(hero), enter(philistine), enter(greek), enter(fear)], cards)).toMatchObject({ hero: 'NEGATED maybe' });
  });

  it('is unsure of an old printing that leaves out what a later one says', () => {
    const fear = card('fear', 'Bringing Fear', BLOCKER);
    const goliath = card('gol', 'Goliath (L)', BLOCKER);
    const hero = made('hero', 'Hero', ATTACKER, 'Draw 2.');
    expect(results([enter(hero), enter(goliath), enter(fear)], [fear, goliath, hero])).toMatchObject({ hero: 'NEGATED maybe' });
  });

  it('knows which half of a two-part card is in use', () => {
    const centurion = 'The Centurion at Capernaum / Roman Centurion (GoC)';
    expect(badges([enter(card('c', centurion, ATTACKER))], [card('c', centurion, ATTACKER)])).toEqual(['c yes']);
    expect(badges([enter(card('c', centurion, BLOCKER))], [card('c', centurion, BLOCKER)])).toEqual([]);
    const blessing = card('nb', 'Naomi’s Blessing / Heartbroken (LoC)', BLOCKER);
    const evil = foe('evil');
    const { mass, waiting } = run([enter(evil), enter(blessing)], [evil, blessing]);
    expect([mass.length, waiting.length, mass[0].effect.sure]).toEqual([1, 1, true]);
    // A Curse in battle is played as an Enhancement, never as an Artifact.
    const curse = card('cu', 'Confusion of Mind [RR2]', BLOCKER);
    expect(badges([enter(evil), enter(curse)], [evil, curse])).toEqual([]);
  });

  it('counts X when the card says what it is', () => {
    const shadrach = card('sh', 'Shadrach (Hananiah) [T2C]', ATTACKER);
    const weak = { ...made('weak', 'EE', BLOCKER, 'Draw 1.'), strength: '1' };
    const strong = { ...made('strong', 'EE', BLOCKER, 'Draw 1.'), strength: '2' };
    expect(results([enter(shadrach), enter(weak), enter(strong)], [shadrach, weak, strong])).toEqual({ weak: 'PREVENTED stopped' });
  });

  it('checks "cannot be prevented if …" as things stood when the card was played', () => {
    const guard = card('hg', 'Herod’s Guard (GoC)', BLOCKER);
    const glory = card('glory', 'Martyred for His Glory', ATTACKER);
    const martyr = card('m', 'Justin Martyr (RoJ)', ATTACKER);
    const inDiscard = { ...martyr, zone: 'discard' };
    const log = [enter(guard), enter(glory)];
    expect(results(log, [guard, glory])).toEqual({ glory: 'PREVENTED stopped' });
    expect(results(log, [guard, glory, inDiscard])).toEqual({ glory: 'PREVENTED resisted' });
    expect(results(log, [guard, glory, { ...inDiscard, ownerId: BLOCKER }])).toEqual({ glory: 'PREVENTED stopped' });
    expect(results([...log, move(martyr, 'territory', 'discard')], [guard, glory, inDiscard])).toEqual({ glory: 'PREVENTED stopped' });
  });

  it('follows a card exchanged into the battle', () => {
    const guard = card('hg', 'Herod’s Guard (GoC)', BLOCKER);
    const archelaus = card('ha', 'Herod Archelaus (GoC)', BLOCKER);
    const faith = card('af', 'Amazing Faith (GoC)', ATTACKER);
    const exchange = act('EXCHANGE', { count: 1, cards: [{ name: guard.name, img: guard.img, fromZone: 'battle' }], received: [{ name: archelaus.name, img: archelaus.img }] });
    const cards = [{ ...guard, zone: 'deck' }, archelaus, faith];
    expect(results([enter(guard), exchange, enter(faith)], cards)).toMatchObject({ ha: expect.stringContaining('NEGATED') });
  });

  describe('The Angel of the Winds negates Evil Characters only when exchanged with a cloud Hero', () => {
    const angel = card('winds', 'The Angel of the Winds (Promo)', ATTACKER);
    const shepherds = card('shep', 'Shepherds of Bethlehem (GoC)', ATTACKER);
    const cloud = { ...made('cloud', 'Hero', ATTACKER, 'Draw 1.'), cardClass: 'Cloud' };
    const greek = card('greek', "Alexander's Destroyers [T2C AB]", BLOCKER);
    const inDeck = { ...angel, zone: 'deck' };
    const exchange = (hero: TableCard) => act('EXCHANGE', {
      count: 1, cards: [{ id: angel.id, name: angel.name, img: angel.img, fromZone: 'battle' }], received: [{ id: hero.id, name: hero.name, img: hero.img }],
    });
    const move = (c: TableCard, from: string, to: string) => act('MOVE_CARD', { cardInstanceId: c.id, cardName: c.name, cardImgFile: c.img, from, to }, 60);

    it('through the exchange', () => {
      expect(results([enter(angel), exchange(shepherds), enter(greek)], [inDeck, shepherds, greek])).toEqual({});
      expect(results([enter(angel), exchange(cloud), enter(greek)], [inDeck, cloud, greek])).toEqual({ greek: 'NEGATED stopped' });
      // Also one that was there first.
      expect(results([enter(greek), enter(angel), exchange(cloud)], [inDeck, cloud, greek])).toEqual({ greek: 'NEGATED stopped' });
    });

    it('by hand, in either order', () => {
      const [back, out] = [move(angel, 'battle', 'deck'), (hero: TableCard) => move(hero, 'deck', 'battle')];
      expect(results([enter(angel), out(cloud), back, enter(greek)], [inDeck, cloud, greek])).toEqual({ greek: 'NEGATED stopped' });
      expect(results([enter(angel), back, out(cloud), enter(greek)], [inDeck, cloud, greek])).toEqual({ greek: 'NEGATED stopped' });
      expect(results([enter(angel), back, out(shepherds), enter(greek)], [inDeck, shepherds, greek])).toEqual({});
    });

    it('by way of the hand', () => {
      const [back, toHand] = [move(angel, 'battle', 'deck'), (hero: TableCard) => move(hero, 'deck', 'hand')];
      const played = (hero: TableCard) => enter(hero, 'hand', 120);
      expect(results([enter(angel), toHand(cloud), back, played(cloud), enter(greek)], [inDeck, cloud, greek])).toEqual({ greek: 'NEGATED stopped' });
      expect(results([enter(angel), back, toHand(cloud), played(cloud), enter(greek)], [inDeck, cloud, greek])).toEqual({ greek: 'NEGATED stopped' });
      expect(results([enter(angel), back, toHand(shepherds), played(shepherds), enter(greek)], [inDeck, shepherds, greek])).toEqual({});
      // One that was in hand all along was not exchanged.
      expect(results([enter(angel), back, played(cloud), enter(greek)], [inDeck, cloud, greek])).toEqual({});
    });

    it('and not while it stays in battle, or when it left for elsewhere', () => {
      expect(results([enter(angel), enter(greek)], [angel, greek])).toEqual({});
      expect(results([enter(angel), move(angel, 'battle', 'discard'), move(cloud, 'deck', 'battle'), enter(greek)], [{ ...angel, zone: 'discard' }, cloud, greek])).toEqual({});
    });
  });

  it('lets a helper save only the cards it names', () => {
    const helper = made('help', 'Hero', ATTACKER, 'Good Acts Enhancements cannot be prevented.');
    const guard = card('dath', 'Dathan, the Follower', BLOCKER);
    const other = { ...made('ge', 'GE', ATTACKER, 'Draw 2.'), reference: 'Genesis 1:1' };
    expect(results([enter(helper), enter(guard), enter(other)], [helper, guard, other])).toEqual({ ge: 'PREVENTED stopped' });
    const acts = { ...other, reference: 'Acts 1:1' };
    expect(results([enter(helper), enter(guard), enter(acts)], [helper, guard, acts])).toEqual({ ge: 'PREVENTED resisted' });
  });
});

describe('"Humble" Lost Soul', () => {
  const HUMBLE = 'Lost Soul "Humble" [James 4:6 (Proverbs 3:34) - EoT]';
  const humble = card('humble', HUMBLE, ATTACKER, { zone: 'land-of-bondage' });
  const dathan = card('dath', 'Dathan, the Follower', BLOCKER);
  const hero = made('hero', 'Hero', ATTACKER, 'Draw 2.');
  const sizes = (attacker: number, blocker: number) => new Map([[ATTACKER, attacker], [BLOCKER, blocker]]);
  const hits = (actions: LoggedAction[], cards: TableCard[], hands: Map<string, number>) => {
    const hit = preventsInBattle(actions, cards, ATTACKER, hands).hits.get('hero');
    return hit && [hit.result, hit.savedBy].filter(Boolean).join(' ');
  };
  const log = [enter(dathan, 'hand', 0), enter(hero)];

  it('is read on every printing', () => {
    const printings = CARDS.filter((c) => c.identifier.includes('"Humble"') || c.name.includes('"Humble"'));
    expect(printings.length).toBe(4);
    for (const { name } of printings) {
      expect(hits(log, [{ ...card('humble', name, ATTACKER), zone: 'land-of-bondage' }, dathan, hero], sizes(3, 4)), name).toBe('resisted humble');
    }
  });

  it('saves your cards only while opponent has more cards in hand', () => {
    const cards = [humble, dathan, hero];
    expect(hits(log, cards, sizes(3, 4))).toBe('resisted humble');
    expect(hits(log, cards, sizes(4, 4))).toBe('stopped');
    expect(hits(log, cards, sizes(5, 4))).toBe('stopped');
    expect(hits(log, [{ ...humble, ownerId: BLOCKER }, dathan, hero], sizes(3, 4))).toBe('stopped');
    expect(hits(log, [{ ...humble, zone: 'deck' }, dathan, hero], sizes(3, 4))).toBe('stopped');
  });

  it('uses the prevent up all the same', () => {
    expect(preventsInBattle(log, [humble, dathan, hero], ATTACKER, sizes(3, 4)).waiting).toEqual([]);
  });

  it('goes by the hands when the card was played, not now', () => {
    const cards = [humble, dathan, hero];
    // Behind when the Hero came in, then drew ahead.
    expect(hits([...log, act('DRAW_MULTIPLE', { count: '3', cards: [] })], cards, sizes(6, 4))).toBe('resisted humble');
    expect(hits([...log, act('DRAW_MULTIPLE', { count: '2', cards: [] }, 0, BLOCKER)], cards, sizes(4, 6))).toBe('stopped');
    // Played another card from hand since.
    const second = made('ge', 'GE', ATTACKER);
    expect(hits([...log, enter(second)], [...cards, second], sizes(3, 4))).toBe('stopped');
    // One was put on the deck, and the log does not say from where.
    const other = made('other', 'GE', ATTACKER);
    expect(hits([...log, act('MOVE_TO_TOP_OF_DECK', { cardInstanceId: 'other', cardName: 'other' })], [...cards, { ...other, zone: 'deck' }], sizes(3, 4))).toBe('maybe');
  });

  // REG 11.1, Play: "A character is played by putting it in battle or a territory."
  it('locks in the hands when a character enters the battle, wherever it came from', () => {
    const cards = [humble, dathan, hero];
    for (const from of ['hand', 'territory', 'deck', 'reserve']) {
      const draws = act('DRAW_MULTIPLE', { count: '5', cards: [] });
      expect(hits([enter(dathan), enter(hero, from), draws], cards, sizes(8, 4)), from).toBe('resisted humble');
    }
    // A "negate all" that is itself off when the Hero comes in, and starts again after its player drew.
    const cloud = made('all', 'Evil Character', BLOCKER, 'Negate Heroes.');
    const back = [enter(cloud), note(cloud, 'Negated'), enter(hero), act('DRAW_MULTIPLE', { count: '5', cards: [] }), note(cloud, '', 'Negated')];
    expect(hits(back, [humble, cloud, hero], sizes(8, 4))).toBe('resisted humble');
    expect(hits(back, [humble, cloud, hero], sizes(9, 4))).toBe('stopped');
  });

  it('never touches a card outside the battle', () => {
    const outside = [made('art', 'Artifact', ATTACKER, 'Draw 1.'), made('home', 'Hero', ATTACKER, 'Draw 1.')].map((c) => ({ ...c, zone: 'territory' }));
    const cloud = made('all', 'Evil Character', BLOCKER, 'Negate Heroes.');
    const { hits: all } = preventsInBattle([enter(cloud), ...log], [humble, cloud, dathan, hero, ...outside], ATTACKER, sizes(3, 4));
    expect([...all.keys()]).toEqual(['hero']);
  });

  it('counts when it was rescued only later', () => {
    const rescued = { ...humble, zone: 'land-of-redemption', ownerId: BLOCKER };
    const rescue = act('RESCUE_LOST_SOUL', { cardInstanceId: 'humble', cardName: humble.name, cardImgFile: humble.img }, 0, BLOCKER);
    expect(hits([...log, rescue], [rescued, dathan, hero], sizes(3, 4))).toBe('resisted humble');
    expect(hits([rescue, ...log], [rescued, dathan, hero], sizes(3, 4))).toBe('stopped');
  });

  it('saves from a "negate all" that was there first, not from one that comes later', () => {
    const cloud = made('all', 'Evil Character', BLOCKER, 'Negate Heroes.');
    const cards = [humble, cloud, hero];
    expect(hits([enter(cloud), enter(hero)], cards, sizes(3, 4))).toBe('resisted humble');
    expect(hits([enter(hero), enter(cloud)], cards, sizes(3, 4))).toBe('stopped');
  });

  it('does not save from your own cards', () => {
    const own = made('own', 'Hero', ATTACKER, 'Prevent the next good card played in battle.');
    expect(hits([enter(own), enter(hero)], [humble, own, hero], sizes(3, 4))).toBe('stopped');
  });

  describe('with a card played outside the battle', () => {
    // Negates its opponent's Lost Souls from a Territory, and John from the battle.
    const enosh = card('enosh', 'Enosh, the Worshiper / Enosh (Mortal) (LoC)', BLOCKER, { zone: 'territory' });
    const meek = card('meek', 'Obed, the Servant / Obed, the Gift (LoC)', BLOCKER, { zone: 'territory', isMeek: true });
    const john = card('john', 'John, the Revelator (RoJ)', BLOCKER);
    const soul = card('soul', 'Lost Soul "Awake" [Ephesians 5:14 - TPC]', ATTACKER, { zone: 'land-of-bondage' });
    const moves = (c: TableCard, from: string, to: string) => act('MOVE_CARD', { cardInstanceId: c.id, cardName: c.name, cardImgFile: c.img, from, to });
    const drawn = moves(soul, 'deck', 'land-of-bondage');
    const onSoul = (actions: LoggedAction[], hands: Map<string, number>, cards = [humble, enosh, meek, soul, hero], attacker: string | undefined = ATTACKER) =>
      preventsInBattle(actions, cards, attacker, hands).hits.get('soul')?.result;

    it('saves a Lost Soul drawn during the battle, from a Territory and from the battle', () => {
      expect(onSoul([enter(hero), drawn], sizes(3, 4))).toBeUndefined();
      expect(onSoul([enter(hero), drawn], sizes(4, 4))).toBe('stopped');
      expect(onSoul([enter(hero), drawn], sizes(3, 4), [enosh, meek, soul, hero])).toBe('stopped');
      const cards = [humble, john, soul, hero];
      expect(onSoul([enter(hero), enter(john), drawn], sizes(3, 4), cards)).toBeUndefined();
      expect(onSoul([enter(hero), enter(john), drawn], sizes(4, 4), cards)).toBe('stopped');
    });

    it('saves an Artifact played in a Territory during the battle', () => {
      const harp = card('soul', "David's Harp", ATTACKER, { zone: 'territory' });
      const log = [enter(hero), moves(harp, 'hand', 'territory')];
      expect(onSoul(log, sizes(3, 4), [humble, enosh, meek, harp, hero])).toBeUndefined();
      expect(onSoul(log, sizes(4, 4), [humble, enosh, meek, harp, hero])).toBe('stopped');
    });

    it('lets a Lost Soul it saved do its work', () => {
      const pigs = card('pigs', 'Lost Soul "Pigs" [Luke 15:16 - RR2]', ATTACKER, { zone: 'land-of-bondage' });
      const nt = { ...made('nt', 'Evil Character', BLOCKER, 'Draw 2.'), reference: 'Acts 2:14' };
      const log = [enter(hero), moves(pigs, 'deck', 'land-of-bondage'), enter(nt, 'territory')];
      const on = (hands: Map<string, number>) => preventsInBattle(log, [humble, enosh, meek, pigs, hero, nt], ATTACKER, hands).hits.get('nt')?.by;
      expect(on(sizes(3, 4))).toBe('pigs');
      expect(on(sizes(4, 4))).toBeUndefined();
    });

    it('goes by the hands when it was drawn, and not by an earlier time on the table', () => {
      expect(onSoul([enter(hero), drawn, act('DRAW_MULTIPLE', { count: '3', cards: [] })], sizes(6, 4))).toBeUndefined();
      expect(onSoul([enter(hero), drawn, act('DRAW_MULTIPLE', { count: '3', cards: [] }, 0, BLOCKER)], sizes(4, 5))).toBe('stopped');
      expect(onSoul([enter(hero), moves(soul, 'land-of-bondage', 'deck'), drawn], sizes(3, 4))).toBeUndefined();
    });

    it('does not save one that was there before the battle, or from a negate that comes later', () => {
      expect(onSoul([enter(hero)], sizes(3, 4))).toBe('stopped');
      expect(onSoul([enter(hero), drawn, enter(john)], sizes(3, 4), [humble, john, soul, hero])).toBe('stopped');
      const turned = (actionType: string) => act(actionType, { cardInstanceId: 'meek' });
      expect(onSoul([enter(hero), drawn, turned('UNMEEK'), turned('MEEK')], sizes(3, 4))).toBe('stopped');
    });

    // "During battle"
    it('ends with the battle', () => {
      expect(onSoul([enter(hero), drawn, act('BATTLE_END', { cards: [] })], sizes(3, 4), [humble, enosh, meek, soul], undefined)).toBe('stopped');
    });

    it('is not thrown off by an answer to one of the table’s questions', () => {
      const ge = made('ge', 'GE', ATTACKER, 'Draw 2.');
      const log = [enter(hero), enter(ge), note(ge, 'Used by hero'), drawn];
      expect(onSoul(log, sizes(3, 4), [humble, enosh, meek, soul, hero, ge])).toBeUndefined();
      expect(onSoul(log, sizes(4, 4), [humble, enosh, meek, soul, hero, ge])).toBe('stopped');
    });
  });

  // REG 11.1, Modifiers: "they cannot be targeted by interrupt, prevent or negate effects".
  it('still works when it is negated, because it is a modifier', () => {
    const cards = [humble, dathan, hero];
    const negate = act('NEGATE', { cardInstanceId: 'humble', previousNote: '' });
    expect(hits([negate, ...log], [{ ...humble, notes: 'Negated' }, dathan, hero], sizes(3, 4))).toBe('resisted humble');
    const altar = card('altar', 'Altar of Ahaz [RR2]', BLOCKER, { zone: 'territory' });
    const blind = card('blind', 'Lost Soul "Blind" [Job 29:15]', BLOCKER, { zone: 'land-of-bondage' });
    const abram = card('abram', 'Abram, the Blameless (Roots)', ATTACKER);
    expect(hits([enter(abram, 'territory'), ...log], [...cards, altar, blind, abram], sizes(3, 4))).toBe('resisted humble');
  });
});

describe('"Pigs" and "Accusers"', () => {
  const PIGS = 'Lost Soul "Pigs" [Luke 15:16 - RR2]';
  const ACCUSERS = 'Lost Soul "Accusers" [Ezra 4:6]';
  const soul = (id: string, name: string, ownerId = BLOCKER) => card(id, name, ownerId, { zone: 'land-of-bondage' });
  const pigs = soul('pigs', PIGS);
  const accusers = soul('acc', ACCUSERS);
  const hero = (id: string, reference: string, ability = 'Draw 2.', over: Partial<TableCard> = {}) =>
    ({ ...made(id, 'Hero', ATTACKER, ability), reference, ...over });
  const nt = hero('nt', 'Acts 2:14');
  const ot = hero('ot', 'Genesis 6:8');
  const table = (actions: LoggedAction[], cards: TableCard[], hands?: Map<string, number>) => {
    const { mass, hits } = preventsInBattle(actions, cards, ATTACKER, hands);
    return {
      banners: mass.map((m) => `${m.card.id}${m.effect.sure ? '' : '?'}: ${m.effect.label}`),
      hits: Object.fromEntries([...hits].map(([id, h]) => [id, [h.result, h.by].filter(Boolean).join(' ')])),
    };
  };

  it('shows from the start of the battle and negates the humans of its testament', () => {
    expect(table([], [pigs, accusers])).toEqual({ banners: ['pigs: NT humans', 'acc: OT humans'], hits: {} });
    expect(table([enter(nt), enter(ot)], [pigs, nt, ot])).toEqual({ banners: ['pigs: NT humans'], hits: { nt: 'stopped pigs' } });
    expect(table([enter(nt), enter(ot)], [accusers, nt, ot]).hits).toEqual({ ot: 'stopped acc' });
  });

  it('negates its own player’s humans and Evil Characters too, and leaves angels and blank cards alone', () => {
    const evil = { ...made('ec', 'Evil Character', BLOCKER, 'Discard a Hero.'), reference: 'Mark 14:10' };
    const gabriel = card('ang', CARDS.find((c) => c.type === 'Hero' && c.name.startsWith('Gabriel') && /^Luke/.test(c.reference) && c.specialAbility)!.name, ATTACKER);
    const blank = hero('blank', 'Acts 2:14', '');
    expect(table([enter(evil), enter(gabriel), enter(blank)], [pigs, evil, gabriel, blank]).hits).toEqual({ ec: 'stopped pigs' });
  });

  it('crumbles on a Hero that cannot be negated or prevented, unless only by another card', () => {
    for (const [ability, result] of [
      ['Draw 2. Cannot be negated.', 'resisted pigs'], ['Draw 2. Cannot be prevented.', 'resisted pigs'], ['Draw 2. Cannot be interrupted.', 'stopped pigs'],
      ['Draw 2. Cannot be negated by an evil card.', 'stopped pigs'], ['Draw 2. Cannot be negated by a card in battle.', 'stopped pigs'], ['Draw 2. Cannot be negated by an opponent.', 'resisted pigs'],
    ]) {
      const h = hero('h', 'Acts 2:14', ability);
      expect(table([enter(h)], [pigs, h]).hits, ability).toEqual({ h: result });
    }
  });

  it('is resisted with the help of "Humble"', () => {
    const humble = soul('humble', 'Lost Soul "Humble" [James 4:6 (Proverbs 3:34) - EoT]', ATTACKER);
    const hit = preventsInBattle([enter(nt)], [pigs, humble, nt], ATTACKER, new Map([[ATTACKER, 2], [BLOCKER, 5]])).hits.get('nt');
    expect(hit).toMatchObject({ result: 'resisted', savedBy: 'humble', by: 'pigs' });
  });

  it('is off while another Lost Soul negates it', () => {
    const blind = soul('blind', 'Lost Soul "Blind" [Job 29:15]', ATTACKER);
    const mockers = soul('mock', 'Lost Soul "Mockers" [II Peter 3:3]', ATTACKER);
    const fbtn = soul('fbtn', 'Lost Soul "Fight by the Numbers" [Luke 19:10 - RR2]', ATTACKER);
    expect(table([enter(nt)], [pigs, blind, nt])).toEqual({ banners: [], hits: { pigs: 'stopped blind' } });
    expect(table([enter(ot)], [accusers, blind, ot])).toEqual({ banners: ['acc: OT humans'], hits: { ot: 'stopped acc' } });
    expect(table([enter(ot)], [accusers, mockers, ot])).toEqual({ banners: [], hits: { acc: 'stopped mock' } });
    expect(table([], [pigs, accusers, fbtn])).toEqual({ banners: [], hits: { pigs: 'stopped fbtn', acc: 'stopped fbtn' } });
    // Those two negate each other: the one that was there first works.
    const drawn = (c: TableCard) => act('MOVE_CARD', { cardInstanceId: c.id, from: 'deck', to: 'land-of-bondage', cardName: c.name, cardImgFile: c.img });
    const on = [pigs, blind, mockers, nt];
    expect(table([drawn(blind), drawn(mockers), act('END_TURN', {}), enter(nt)], on)).toEqual({ banners: [], hits: { pigs: 'stopped blind', mock: 'stopped blind' } });
    expect(table([drawn(mockers), drawn(blind), act('END_TURN', {}), enter(nt)], on)).toEqual({ banners: ['pigs: NT humans'], hits: { blind: 'stopped mock', nt: 'stopped pigs' } });
  });

  it('is off while an Artifact, a Fortress or a territory class character negates Lost Souls', () => {
    const inTerritory = (name: string, over = {}) => card('x', name, ATTACKER, { zone: 'territory', ...over });
    for (const name of ['Altar of Ahaz [RR2]', 'I Am Redemption (Roots)', 'Moses (CoW)']) {
      expect(table([], [pigs, inTerritory(name)]), name).toEqual({ banners: [], hits: { pigs: 'stopped x' } });
      expect(table([], [pigs, inTerritory(name, { faceDown: true })]).banners, name).toEqual(['pigs: NT humans']);
      expect(table([], [pigs, inTerritory(name, { zone: 'deck' })]).banners, name).toEqual(['pigs: NT humans']);
    }
    // Not territory class: it does nothing until it is in the battle.
    expect(table([], [accusers, inTerritory('Abram, the Blameless (Roots)')]).banners).toEqual(['acc: OT humans']);
    // Works only while a human Hero is in battle, and then before the Hero is touched.
    const raid = inTerritory('Dragon Raid (Promo)', { zone: 'land-of-bondage' });
    expect(table([], [pigs, raid]).banners).toEqual(['pigs: NT humans']);
    expect(table([enter(nt)], [pigs, raid, nt])).toEqual({ banners: [], hits: { pigs: 'stopped x' } });
    // "(except Daniel Lost Souls)", while there is one.
    const divine = inTerritory('Kingdom of the Divine');
    expect(table([], [pigs, divine]).banners).toEqual(['pigs: NT humans']);
    expect(table([], [pigs, divine, { ...soul('dan', PIGS), specialAbility: '', reference: 'Daniel 3:7' }]).banners).toEqual([]);
  });

  it('stops when a card in battle negates Lost Souls, if that card works', () => {
    const abram = card('abram', 'Abram, the Blameless (Roots)', ATTACKER);
    // "Cannot be prevented", so "Accusers" does not stop it.
    expect(table([enter(abram)], [accusers, abram])).toEqual({ banners: [], hits: { acc: 'stopped abram' } });
    // "Negate special abilities (except band abilities) on Evil Characters and Lost Souls."
    const john = card('john', 'John, the Revelator (RoJ)', ATTACKER);
    expect(table([enter(john)], [accusers, john])).toEqual({ banners: ['john: Evil Characters'], hits: { acc: 'stopped john' } });
    // An ordinary Hero is negated before it can negate anything.
    const simon = hero('simon', 'Luke 6:15', 'Negate Lost Souls.');
    expect(table([enter(simon)], [pigs, simon])).toEqual({ banners: ['pigs: NT humans'], hits: { simon: 'stopped pigs' } });
    // What came before has lost its "Draw 2" for good.
    expect(table([enter(ot), enter(abram)], [accusers, abram, ot]).hits).toEqual({ acc: 'stopped abram', ot: 'stopped acc' });
  });

  it('goes by the "Negated" note, and by where it is', () => {
    expect(table([enter(nt)], [{ ...pigs, notes: 'Negated' }, nt])).toEqual({ banners: [], hits: {} });
    expect(table([enter(nt), note(pigs, 'Negated')], [{ ...pigs, notes: 'Negated' }, nt])).toEqual({ banners: [], hits: { nt: 'stopped pigs' } });
    for (const over of [{ zone: 'deck' }, { zone: 'land-of-redemption' }, { isMeek: true }, { faceDown: true }]) {
      expect(table([enter(nt)], [{ ...pigs, ...over }, nt]), JSON.stringify(over)).toEqual({ banners: [], hits: {} });
    }
  });

  it('stops when it leaves the Land of Bondage, rescued or not', () => {
    const late = hero('late', 'Acts 2:14', 'Draw 2.');
    for (const to of ['land-of-redemption', 'deck', 'discard']) {
      const leaves = act('MOVE_CARD', { cardInstanceId: 'pigs', from: 'land-of-bondage', to, cardName: pigs.name, cardImgFile: pigs.img });
      expect(table([enter(nt), leaves, enter(late)], [{ ...pigs, zone: to }, nt, late]).hits, to).toEqual({ nt: 'stopped pigs' });
    }
  });

  it('starts when it is drawn during the battle', () => {
    const drawn = act('MOVE_CARD', { cardInstanceId: 'pigs', from: 'deck', to: 'land-of-bondage', cardName: pigs.name, cardImgFile: pigs.img }, 0, BLOCKER);
    const late = hero('late', 'Acts 2:14', 'Draw 2. Cannot be prevented.');
    // Too late to be a prevent, so "cannot be prevented" does not help.
    expect(table([enter(late), drawn], [pigs, late]).hits).toEqual({ late: 'stopped pigs' });
    expect(table([enter(late)], [{ ...pigs, zone: 'deck' }, late]).hits).toEqual({});
  });

  it('does not follow what the other Lost Souls do in battle', () => {
    const others = CARDS.filter((c) => c.type === 'Lost Soul' && battleEffectOf({ ...pigs, name: c.name, specialAbility: c.specialAbility })).map((c) => c.name);
    expect(others.sort()).toEqual([
      ACCUSERS, PIGS, 'Lost Soul "Punisher" [Jeremiah 17:9 - LR]', 'Lost Soul "Punisher" [Jeremiah 17:9 - RR]', 'Lost Soul "Salty" [Matthew 5:13]', 'Lost Soul Jeremiah 17:9 (Punisher)',
    ]);
    const fbtn = soul('fbtn', 'Lost Soul "Fight by the Numbers" [Luke 19:10 - RR2]');
    expect(table([enter(nt)], [fbtn, soul('fg', 'Lost Soul "Forgotten" [Ezekiel 34:4]'), nt])).toEqual({ banners: [], hits: { fg: 'stopped fbtn' } });
  });

  it('"Salty" prevents Enhancements until there is an Evil Character', () => {
    const salty = soul('salty', 'Lost Soul "Salty" [Matthew 5:13]');
    const early = made('early', 'GE', ATTACKER, 'Draw 2.');
    const firm = made('firm', 'GE', ATTACKER, 'Draw 2. Cannot be prevented.');
    const late = made('late', 'GE', ATTACKER, 'Draw 2.');
    const evil = made('ec', 'Evil Character', BLOCKER, 'Draw 1.');
    const cards = [salty, ot, early, firm, late, evil];
    expect(table([enter(ot), enter(early), enter(firm)], cards)).toEqual({ banners: ['salty: Enhancements'], hits: { early: 'stopped salty', firm: 'resisted salty' } });
    expect(table([enter(ot), enter(evil), enter(late)], cards)).toEqual({ banners: [], hits: {} });
    const blind = soul('blind', 'Lost Soul "Blind" [Job 29:15]', ATTACKER);
    expect(table([enter(ot), enter(early)], [...cards, blind])).toEqual({ banners: [], hits: { salty: 'stopped blind' } });
  });

  describe('"Punisher"', () => {
    const punisher = soul('pun', 'Lost Soul "Punisher" [Jeremiah 17:9 - RR]');
    const good = (id: string, brigade: string, over: Partial<TableCard> = {}) => ({ ...made(id, 'Hero', ATTACKER, 'Draw 2.'), brigade, zone: 'territory', ...over });
    const h = hero('h', 'Acts 2:14', 'Draw 2.', { brigade: 'Blue' });
    const three = [h, good('a', 'Green'), good('b', 'White/Blue')];
    const at = (...more: TableCard[]) => table([enter(h)], [punisher, ...three, ...more]);
    const on = { banners: ['pun: opponent’s Heroes'], hits: { h: 'stopped pun' } };
    const off = { banners: [], hits: {} };

    it('needs more than 3 good brigades in play', () => {
      expect(at()).toEqual(off);
      expect(at(good('c', 'Red'))).toEqual(on);
      expect(table([enter(h)], [{ ...punisher, name: 'x', specialAbility: abilityOf('Lost Soul Jeremiah 17:9 (Punisher)') }, ...three, good('c', 'Red')])).toEqual(on);
      expect(at(good('c', 'Multi'))).toEqual(on);
      expect(table([enter(h)], [punisher, h, good('a', 'Multi')])).toEqual(on);
    });

    it('counts only the good cards of an opponent, in play and face up', () => {
      for (const over of [
        { ownerId: BLOCKER }, { zone: 'discard' }, { faceDown: true }, { type: 'Site', alignment: 'Neutral', zone: 'land-of-bondage' },
        { type: 'Evil Character', alignment: 'Evil', brigade: 'Gold' }, { type: 'Covenant' }, { brigade: 'Green (Red)' },
      ]) expect(at(good('c', 'Red', over)), JSON.stringify(over)).toEqual(off);
      expect(at(good('c', 'Green (Red)', { isMeek: true }))).toEqual(on);
    });

    it('is in doubt when a card could be good or evil', () => {
      expect(at(good('c', 'Red/Brown', { type: 'Hero/Evil Character', alignment: 'Neutral' }))).toEqual({ banners: ['pun?: opponent’s Heroes'], hits: { h: 'maybe pun' } });
      expect(at(good('c', 'White/Brown', { type: 'Hero/Evil Character', alignment: 'Neutral' }))).toEqual(off);
    });

    it('starts when the fourth comes into play, and stops when it leaves', () => {
      const red = made('ge', 'GE', ATTACKER, 'Draw 1.');
      const ge = { ...red, brigade: 'Red' };
      expect(table([enter(h), enter(ge)], [punisher, ...three, ge])).toEqual(on);
      const leaves = act('MOVE_CARDS_BATCH', { toZone: 'discard', cards: [{ name: ge.name, img: ge.img, from: 'battle' }] }, 60);
      expect(table([enter(h), enter(ge), leaves], [punisher, ...three, { ...ge, zone: 'discard' }])).toEqual(off);
    });

    it('leaves its own player’s Heroes alone', () => {
      const own = { ...h, id: 'own', name: 'own', img: 'own.jpg', ownerId: BLOCKER };
      expect(table([enter(own)], [punisher, own, good('a', 'Multi')]).hits).toEqual({});
    });
  });

  it('names a Lost Soul by its nickname', () => {
    expect(shortName(PIGS)).toBe('“Pigs”');
    expect(shortName('Abram, the Blameless (Roots)')).toBe('Abram, the Blameless');
  });
});

it('leaves out of the log what a negate put back, until the negate is undone', () => {
  const drawn = act('MOVE_CARD', { cardInstanceId: 'a', from: 'deck', to: 'hand' });
  const later = act('SET_PHASE', {});
  const negate = act('NEGATE', { cardInstanceId: 'x', undone: [{ actionType: drawn.actionType, payload: drawn.payload }] });
  expect(liveLog([drawn, later, negate])).toEqual([later, negate]);
  expect(liveLog([drawn, later, negate, undo(negate)])).toEqual([drawn, later]);
});

it('Peleg negates evil multi-brigade and evil territory class cards', () => {
  const peleg = card('peleg', 'Peleg, the Divider / Peleg, the Tributary (LoC)', ATTACKER);
  const foe = (id: string, over: Partial<TableCard>) => ({ ...made(id, 'Evil Character', BLOCKER, 'Draw 1.'), brigade: 'Black', ...over });
  const cards = [peleg, foe('plain', {}), foe('two', { brigade: 'Black/Gold' }), foe('tc', { cardClass: 'Territory' })];
  const { hits } = run(cards.map((c) => enter(c)), cards);
  expect(cards.map((c) => hits.get(c.id)?.result)).toEqual([undefined, undefined, 'stopped', 'stopped']);
});
