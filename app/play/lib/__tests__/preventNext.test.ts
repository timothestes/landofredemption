import { describe, expect, it } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { preventNextOf, preventsInBattle, resistsPrevent, type LoggedAction, type TableCard } from '../preventNext';

const ATTACKER = '1';
const BLOCKER = '2';

const abilityOf = (name: string) => CARDS.find((c) => c.name === name)!.specialAbility;

/** A real card, on the table for `ownerId`. */
function card(id: string, name: string, ownerId: string, over: Partial<TableCard> = {}): TableCard {
  const c = CARDS.find((x) => x.name === name);
  if (!c) throw new Error(`No card "${name}"`);
  return { id, name, img: c.imgFile, ownerId, zone: 'battle', type: c.type, alignment: c.alignment, specialAbility: c.specialAbility, notes: '', ...over };
}
/** A made-up card with the text a test needs. */
const made = (id: string, type: string, ownerId: string, specialAbility = ''): TableCard => ({
  id, name: id, img: `${id}.jpg`, ownerId, zone: 'battle', type,
  alignment: /ge|hero/i.test(type) ? 'Good' : 'Evil', specialAbility, notes: '',
});

let nextId = 1n;
const act = (actionType: string, payload: object, at = 0): LoggedAction => ({
  id: nextId++, actionType, payload: JSON.stringify(payload), timestamp: { microsSinceUnixEpoch: BigInt(at) * 1_000_000n },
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
      "King's Daughter (Roots)", 'Meshach (Mishael) (PoC)', 'Naphtali, the Vocal', 'Death, the Ashen Rider', 'Order to Kill',
      'Zechariah, the Silent (GoC)', 'The Stars [RR2]', 'Serug, the Branch / Serug, the Pruned (LoC)', 'Emperor Domitian [EoT]',
    ]) expect(preventNextOf(abilityOf(name)), name).toMatchObject({ sure: false });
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
    expect(resistsPrevent(text('Draw 2. Cannot be negated by a Philistine.'), evil)).toBe('maybe');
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
    expect([...hits]).toEqual([['ge', { result: 'prevented', actionId: String(log[2].id) }]]);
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
    expect(hitOn([enter(dathan), leave, enter(goodEnh, 'hand', 61)], [gone, goodEnh], goodEnh)).toBe('prevented');
  });

  it('does nothing once its card is stamped "Negated"', () => {
    expect(waitingIds([enter(dathan), note(dathan, 'Negated')], [{ ...dathan, notes: 'Negated' }])).toEqual([]);
    expect(hitOn([enter(dathan), note(dathan, 'Negated'), enter(goodEnh)], cards, goodEnh)).toBeUndefined();
  });

  it('keeps the stamp when the preventing card is negated afterwards', () => {
    expect(hitOn([enter(dathan), enter(goodEnh), note(dathan, 'Negated')], cards, goodEnh)).toBe('prevented');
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

  it('starts over with the next battle', () => {
    expect(waitingIds([enter(dathan), act('BATTLE_END', {})], cards)).toEqual([]);
  });

  it('counts a character as a card played, but not cards that come in together', () => {
    const hero = made('h', 'Hero', ATTACKER);
    expect(hitOn([enter(dathan), enter(hero, 'territory')], [dathan, hero], hero)).toBe('prevented');
    const together = act('MOVE_CARDS_BATCH', { toZone: 'battle', cards: [dathan, hero].map((c) => ({ name: c.name, img: c.img, from: 'territory' })) });
    expect(hitOn([together], [dathan, hero], hero)).toBeUndefined();
  });

  it('a prevented card prevents nothing itself', () => {
    const cymbals = card('b', 'Bronze Cymbals', ATTACKER);
    const log = [enter(dathan), enter(cymbals), enter(evilEnh)];
    expect(hitOn(log, [dathan, cymbals, evilEnh], cymbals)).toBe('prevented');
    expect(hitOn(log, [dathan, cymbals, evilEnh], evilEnh)).toBeUndefined();
  });

  it('checks "by opponent" and "if blocking"', () => {
    const saph = card('s', 'Saph (I)', BLOCKER);
    expect(hitOn([enter(saph), enter(evilEnh)], [saph, evilEnh], evilEnh)).toBeUndefined();
    expect(hitOn([enter(saph), enter(goodEnh)], [saph, goodEnh], goodEnh)).toBe('prevented');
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
    expect(hitOn([enter(helper), enter(dathan), enter(goodEnh)], [helper, dathan, goodEnh], goodEnh)).toBe('maybe');
  });
});
