import { describe, expect, it } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { asksFor } from '../asks';
import { hopPose, hops, KNOCK_MS, knockPose, TOSS_HIT_MS, TOSS_MS, tossPose, tossPower } from '../cardTravel';
import { preventsInBattle, type LoggedAction } from '../preventNext';
import type { TableCard } from '../tableCard';
import { decreaseLabel, decreasesFrom, negatesTosses, tossesIn, tossOf, tossOffers, tossStrength, undoneTosses } from '../toss';
import { readTossNote, tossNote } from '../tossNote';

const ME = '1';
const YOU = '2';
const HERO = 'Caleb (FoM)';
const VILLAIN = 'Naaman';

const textOf = (name: string) => {
  const c = CARDS.find((x) => x.name === name);
  if (!c) throw new Error(`No card "${name}"`);
  return c.specialAbility;
};
function card(id: string, name: string, ownerId: string, over: Partial<TableCard> = {}): TableCard {
  const c = CARDS.find((x) => x.name === name)!;
  return { id, name, img: c.imgFile, ownerId, zone: 'battle', type: c.type, alignment: c.alignment, specialAbility: c.specialAbility,
    brigade: c.brigade, strength: c.strength, toughness: c.toughness, identifier: c.identifier, reference: c.reference, notes: '', ...over };
}
/** A plain card of that kind. */
const hero = (id: string, ownerId = ME, over: Partial<TableCard> = {}) => card(id, HERO, ownerId, { name: `Hero ${id}`, img: id, specialAbility: 'Draw 1.', ...over });
const villain = (id: string, ownerId = YOU, over: Partial<TableCard> = {}) => card(id, VILLAIN, ownerId, { name: `Villain ${id}`, img: id, specialAbility: 'Discard a Hero.', ...over });
const enh = (id: string, ownerId: string, type: 'GE' | 'EE', over: Partial<TableCard> = {}): TableCard => ({
  id, name: `Enh ${id}`, img: id, ownerId, zone: 'battle', type, alignment: type === 'GE' ? 'Good' : 'Evil', specialAbility: 'Draw 2.',
  brigade: type === 'GE' ? 'Red' : 'Black', strength: '3', toughness: '1', identifier: '', reference: 'Genesis 1:1', notes: '', ...over });

let nextId = 1n;
const act = (actionType: string, payload: object, by = ME): LoggedAction => ({
  id: nextId++, playerId: BigInt(by), actionType, payload: JSON.stringify(payload), timestamp: { microsSinceUnixEpoch: nextId * 10_000_000n } });
const move = (c: TableCard, to = 'battle', from = 'hand') => act('MOVE_CARD', { cardInstanceId: c.id, cardName: c.name, cardImgFile: c.img, from, to }, c.ownerId);
const tossed = (c: TableCard, at: TableCard) => [act('SET_NOTE', { cardInstanceId: c.id, note: tossNote(at), previousNote: '' }), move(c, 'discard', 'battle')];

const offers = (log: LoggedAction[], cards: TableCard[], attacker = ME) =>
  tossOffers(log, attacker, preventsInBattle(log, cards, attacker)).map((o) => `${o.source.id} tosses ${o.card.id} at ${o.targets.map((t) => t.id)}${o.sure ? '' : '?'}`);

describe('reading the catalog', () => {
  it('knows every card that says toss', () => {
    const unread = CARDS.filter((c) => /\btoss/i.test(c.specialAbility) && !tossOf(c.specialAbility) && !negatesTosses(c.specialAbility)).map((c) => c.name);
    // Tosses what it reveals from the deck: that is done with "Toss" in the card menu.
    expect(unread).toEqual(['Casting Stones', 'Casting Stones (CoW AB)']);
  });

  it('reads which Enhancements, and when', () => {
    expect(tossOf(textOf("Herod's Temple (GoC)"))).toMatchObject({ which: 'all', price: 'reserve', sure: true, aloneIs: { match: [{ testament: 'NT', human: true }] } });
    expect(tossOf(textOf('Roman Spearmen'))).toEqual({ which: 'all', conditions: [{ kind: 'alone', lasting: true }], sure: true });
    expect(tossOf(textOf('Jeremiah, Hope Bringer'))).toEqual({ which: 'next', color: 'evil', conditions: [], sure: true });
    expect(tossOf(textOf('Coliseum'))).toMatchObject({ says: { word: 'cannot be negated', orBlank: true } });
    expect(tossOf(textOf('Bow of Battle'))).toMatchObject({ which: 'one', by: 'you', sure: false });
    expect(tossOf(textOf('King Saul (CoW)'))).toMatchObject({ which: 'next', color: 'evil', by: 'you', sure: false });
    expect(tossOf(textOf('Questioning Christ (GoC)'))).toMatchObject({ color: 'good', atMostX: 'toughness' });
  });

  it('is unsure of a condition it cannot read', () => {
    expect(tossOf(textOf('Michael, Chief Prince'))).toMatchObject({ multiBrigade: true, sure: false });
  });
});

describe('what can be tossed', () => {
  it('Herod’s Temple: only after its top card is reserved, and only with one N.T. human', () => {
    const temple = card('temple', "Herod's Temple (GoC)", ME, { zone: 'territory' });
    const nt = hero('nt', ME, { reference: 'Luke 1:1', identifier: 'Disciple' });
    const foe = villain('foe');
    const sword = enh('sword', YOU, 'EE');
    const reserve = () => act('RESERVE_TOP_OF_DECK', { sourceCardName: "Herod's Temple (GoC)", cards: [] });
    const cards = [temple, nt, foe, sword];
    expect(offers([move(nt), move(foe), move(sword)], cards)).toEqual([]);
    expect(offers([move(nt), reserve(), move(foe), move(sword)], cards)).toEqual(['temple tosses sword at nt']);
    // Reserved after the Enhancement was played, or before the battle.
    expect(offers([move(nt), move(foe), move(sword), reserve()], cards)).toEqual([]);
    expect(offers([reserve(), move(nt), move(foe), move(sword)], cards)).toEqual([]);
    const two = hero('two');
    expect(offers([move(nt), move(two), reserve(), move(foe), move(sword)], [...cards, two])).toEqual([]);
    const ot = { ...nt, reference: 'Genesis 1:1' };
    expect(offers([move(ot), reserve(), move(foe), move(sword)], [temple, ot, foe, sword])).toEqual([]);
  });

  it('Herod’s Temple: was active before Roman Spearmen, so it tosses their Enhancement', () => {
    const cards = [card('temple', "Herod's Temple (GoC)", ME, { zone: 'territory' }), card('joanna', 'Joanna, the Generous / Joanna, Wife of Chuza (GoC)', ME),
      card('spear', 'Roman Spearmen', YOU), card('weapon', "Goliath's Spear [L]", YOU)];
    const reserve = act('RESERVE_TOP_OF_DECK', { sourceCardName: "Herod's Temple (GoC)", cards: [] });
    const [, joanna, spear, weapon] = cards;
    const log = [move(joanna), reserve, move(spear), move(weapon)];
    expect(offers(log.map((a, i) => ({ ...a, id: BigInt(i + 1) })), cards)).toEqual(['temple tosses weapon at joanna']);
    expect(offers([joanna, spear].map((c) => move(c)).concat({ ...reserve, id: nextId++ }, move(weapon)), cards)).toEqual(['spear tosses weapon at joanna']);
  });

  it('Curses and Covenants, but not one that is active as an Artifact', () => {
    const temple = card('temple', "Herod's Temple (GoC)", ME, { zone: 'territory' });
    const nt = hero('nt', ME, { reference: 'Luke 1:1', identifier: 'Disciple' });
    const foe = villain('foe');
    const curse = card('curse', 'Besieged', YOU);
    const covenant = card('covenant', 'Covenant of Eden', ME);
    const reserve = act('RESERVE_TOP_OF_DECK', { sourceCardName: "Herod's Temple (GoC)", cards: [] });
    const log = [move(nt), { ...reserve, id: nextId++ }, move(foe)];
    expect(offers([...log, move(curse), move(covenant)], [temple, nt, foe, curse, covenant])).toEqual(['temple tosses curse at nt', 'temple tosses covenant at foe']);
    expect(offers([...log, move(covenant, 'territory')], [temple, nt, foe, { ...covenant, zone: 'territory' }])).toEqual([]);
  });

  it('The Cross and Coliseum: from the Territory, and the one that was there first when both fit', () => {
    const cross = card('cross', 'The Cross (GoC UR+)', ME, { zone: 'territory' });
    const coliseum = card('col', 'Coliseum', YOU, { zone: 'territory' });
    const [h, foe] = [hero('h'), villain('foe')];
    const firm = enh('firm', YOU, 'EE', { specialAbility: 'Discard a Hero. Cannot be negated.' });
    const blank = enh('blank', ME, 'GE', { specialAbility: '' });
    const plain = enh('plain', ME, 'GE');
    const battle = () => [move(h), move(foe), move(firm), move(blank), move(plain)];
    const cards = [cross, coliseum, h, foe, firm, blank, plain];
    const lay = (c: TableCard) => move(c, 'territory');
    expect(offers([lay(cross), lay(coliseum), act('END_TURN', {}), ...battle()], cards)).toEqual(['cross tosses firm at h', 'col tosses blank at foe']);
    expect(offers([lay(coliseum), lay(cross), act('END_TURN', {}), ...battle()], cards)).toEqual(['col tosses firm at h', 'col tosses blank at foe']);
    // Turned face up is when it becomes active, and it does not reach back.
    const up = () => act('FLIP', { cardInstanceId: 'cross', isFlipped: false });
    expect(offers([lay(cross), lay(coliseum), up(), act('END_TURN', {}), ...battle()], cards)).toEqual(['col tosses firm at h', 'col tosses blank at foe']);
    expect(offers([lay(cross), act('END_TURN', {}), ...battle(), up()], [cross, h, foe, firm])).toEqual([]);
  });

  it('nothing is tossed by a card that is negated, and a toss it made before is undone', () => {
    const temple = card('temple', "Herod's Temple (GoC)", ME, { zone: 'territory' });
    const nt = hero('nt', ME, { reference: 'Luke 1:1', identifier: 'Disciple' });
    const foe = villain('88');
    const sword = enh('77', YOU, 'EE');
    const reserve = () => act('RESERVE_TOP_OF_DECK', { sourceCardName: "Herod's Temple (GoC)", cards: [] });
    const negate = () => act('SET_NOTE', { cardInstanceId: 'temple', note: 'Negated', previousNote: '' });
    const stamped = { ...temple, notes: 'Negated' };
    expect(offers([move(nt), reserve(), move(foe), negate(), move(sword)], [stamped, nt, foe, sword])).toEqual([]);
    // "Negate good cards" is every one in play, not only those in battle.
    const boss = villain('boss', YOU, { specialAbility: 'Negate good cards.' });
    expect(offers([move(nt), reserve(), move(boss), move(sword)], [temple, nt, boss, sword])).toEqual([]);
    const here = villain('boss', YOU, { specialAbility: 'Negate good cards in battle.' });
    expect(offers([move(nt), reserve(), move(here), move(sword)], [temple, nt, here, sword])).toEqual(['temple tosses 77 at nt']);

    const inDiscard = { ...sword, zone: 'discard' };
    const undone = (log: LoggedAction[], cards: TableCard[]) => undoneTosses(log, ME, preventsInBattle(log, cards, ME)).map((u) => `${u.source.id} did not toss ${u.card.id}`);
    const thrown = [move(nt), reserve(), move(foe), move(sword), ...tossed(sword, foe)];
    expect(undone(thrown, [temple, nt, foe, inDiscard])).toEqual([]);
    expect(undone([...thrown, negate()], [stamped, nt, foe, inDiscard])).toEqual(['temple did not toss 77']);
    expect(undone([...thrown, move(boss)], [temple, nt, foe, boss, inDiscard])).toEqual(['temple did not toss 77']);
    // Joanna would toss it too, but only from when she is blocked, and the Temple was there before that.
    const joanna = card('joanna', 'Joanna, the Generous / Joanna, Wife of Chuza (GoC)', ME);
    expect(undone([move(joanna), reserve(), move(foe), move(sword), ...tossed(sword, foe), negate()], [stamped, joanna, foe, inDiscard])).toEqual(['temple did not toss 77']);
    // It goes back where it was played from, and is not played (Discord rulings, 2025-11-17).
    const home = (from: string) => {
      const log = [move(nt), reserve(), move(foe), move(sword, 'battle', from), ...tossed(sword, { ...nt, id: '66' }), negate()];
      const cards = [stamped, nt, foe, inDiscard];
      return undoneTosses(log, ME, preventsInBattle(log, cards, ME))[0].home;
    };
    expect(['hand', 'reserve', 'deck'].map(home)).toEqual(['hand', 'reserve', 'deck']);
    // Only what is certain goes back by itself.
    const sure = (log: LoggedAction[], cards: TableCard[]) => undoneTosses(log, ME, preventsInBattle(log, cards, ME)).map((u) => u.sure);
    expect(sure([...thrown, move(boss)], [temple, nt, foe, boss, inDiscard])).toEqual([true]);
    const stampedJoanna = { ...joanna, notes: 'Negated' };
    const negateJoanna = () => act('SET_NOTE', { cardInstanceId: 'joanna', note: 'Negated', previousNote: '' });
    expect(sure([move(joanna), move(foe), move(sword), ...tossed(sword, foe), negateJoanna()], [stampedJoanna, foe, inDiscard])).toEqual([true]);
    // Negated before: another way tossed it. And once it is back there is nothing left to undo.
    expect(undone([move(nt), reserve(), move(foe), negate(), move(sword), ...tossed(sword, foe)], [stamped, nt, foe, inDiscard])).toEqual([]);
    expect(undone([...thrown, negate(), move(sword, 'battle', 'discard')], [stamped, nt, foe, sword])).toEqual([]);
    const actions = [...thrown, negate()];
    const cards = [stamped, nt, foe, inDiscard];
    const ask = (me: string) => asksFor({ actions, cards, attackerOwnerId: ME, handSizes: new Map(), me, now: preventsInBattle(actions, cards, ME), phase: 'battle', myTurn: me === ME });
    expect(ask(YOU)).toMatchObject([{ text: "Enh 77 was not tossed", putBack: true, putsBack: true }]);
    expect(ask(ME)).toEqual([]);
  });

  it('Roman Spearmen: both players’ Enhancements, each at the opponent of its player, while alone as they are played', () => {
    const spearmen = card('spear', 'Roman Spearmen', YOU);
    const h = hero('h');
    const good = enh('good', ME, 'GE');
    const evil = enh('evil', YOU, 'EE');
    expect(offers([move(h), move(spearmen), move(good), move(evil)], [spearmen, h, good, evil])).toEqual(['spear tosses good at spear', 'spear tosses evil at h']);
    const friend = villain('friend');
    expect(offers([move(h), move(spearmen), move(good), move(friend), move(evil)], [spearmen, h, good, evil, friend])).toEqual(['spear tosses good at spear,friend']);
  });

  it('"The next" is one Enhancement, and is used up when that one is tossed', () => {
    const jeremiah = card('jer', 'Jeremiah, Hope Bringer', ME);
    const foe = villain('foe');
    const [a, b] = [enh('a', YOU, 'EE'), enh('b', YOU, 'EE')];
    const log = [move(jeremiah), move(foe), move(a)];
    expect(offers(log, [jeremiah, foe, a])).toEqual(['jer tosses a at jer']);
    expect(offers([...log, ...tossed(a, foe), move(b)], [jeremiah, foe, { ...a, zone: 'discard' }, b])).toEqual([]);
  });

  it('goes by the text and the brigades of the Enhancement', () => {
    const angel = card('angel', 'The Strong Angel (RoJ)', ME);
    const foe = villain('foe');
    const firm = enh('firm', YOU, 'EE', { specialAbility: 'Discard a Hero. Cannot be negated.' });
    const plain = enh('plain', YOU, 'EE');
    expect(offers([move(angel), move(foe), move(firm), move(plain)], [angel, foe, firm, plain])).toEqual(['angel tosses firm at angel']);
    const doubt = card('doubt', 'Doubt (LoC)', YOU, { type: 'Evil Character', alignment: 'Evil' });
    const h = hero('h');
    const both = enh('both', ME, 'GE', { brigade: 'Green/Red' });
    const red = enh('red', ME, 'GE');
    expect(offers([move(h), move(doubt), move(both), move(red)], [h, doubt, both, red])).toEqual(['doubt tosses both at doubt']);
  });

  it('stops for "Negate toss abilities", unless the card that tosses cannot be negated', () => {
    const lampstand = card('lamp', 'The Golden Lampstand [RR2]', ME, { zone: 'territory' });
    const h = hero('h');
    const spearmen = card('spear', 'Roman Spearmen', YOU);
    const cyrus = card('cyrus', 'Cyrus, the Great', YOU);
    const e = enh('e', ME, 'GE', { specialAbility: 'Interrupt the battle.' });
    expect(offers([move(h), move(spearmen), move(e)], [lampstand, h, spearmen, e])).toEqual([]);
    expect(offers([move(h), move(cyrus), move(e)], [lampstand, h, cyrus, e])).toEqual(['cyrus tosses e at cyrus']);
  });

  it('asks the player of the Enhancement, whichever card tosses it', () => {
    const spearmen = card('spear', 'Roman Spearmen', YOU);
    const h = hero('h');
    const good = enh('good', ME, 'GE', { specialAbility: 'Negate an evil card.' });
    const cards = [h, spearmen, good];
    const actions = [move(h), move(spearmen), move(good)];
    const ask = (me: string) => asksFor({ actions, cards, attackerOwnerId: ME, handSizes: new Map(), me, now: preventsInBattle(actions, cards, ME), phase: 'battle', myTurn: me === ME });
    // It is not used, so nobody is asked what it negates.
    expect(ask(ME)).toMatchObject([{ text: 'Choose who to toss it at', toss: { targets: [{ id: 'spear' }] } }]);
    expect(ask(ME)).toHaveLength(1);
    expect(ask(YOU)).toEqual([]);
  });
});

describe('what a toss does', () => {
  const foe = villain('77');
  const sword = enh('12', YOU, 'EE', { strength: '5', toughness: '2' });
  const inDiscard = { ...sword, zone: 'discard' };
  const take = (log: LoggedAction[], cards: TableCard[]) => [...decreasesFrom(tossesIn(log), (id) => cards.find((c) => c.id === id))].map(([id, d]) => `${id} ${decreaseLabel(d)}`);

  it('writes the character on the card, within 40 characters', () => {
    const note = tossNote({ id: '18446744073709551615', name: 'Shadrach, Meshach, and Abednego of Babylon' });
    expect(note.length).toBeLessThanOrEqual(40);
    expect(readTossNote(note)?.targetId).toBe('18446744073709551615');
  });

  it('takes the printed strength off both numbers', () => {
    expect(take([move(foe), move(sword), ...tossed(sword, foe)], [foe, inDiscard])).toEqual(['77 −5/−5']);
    expect(tossStrength({ ...sword, strength: '' })).toBe(0);
    expect(tossStrength({ ...sword, strength: 'X' })).toBeNull();
    // An X is fixed as the card is played.
    const love = { ...sword, strength: 'X', identifier: 'X = # of your Evil Characters' };
    const played = [{ card: love, actionId: 1n, table: { battle: [foe, love], others: [] } }];
    const loveGone = { ...love, zone: 'discard' };
    expect([...decreasesFrom(new Map([['12', '77']]), () => loveGone, played)]).toEqual([['77', { by: 1, unsure: false }]]);
    expect([...decreasesFrom(new Map([['12', '77']]), () => loveGone)]).toEqual([['77', { by: 0, unsure: true }]]);
    // Extortion, the evil half of Restitution.
    expect(tossStrength({ ...sword, strength: '4(2)', dual: true })).toBe(2);
    expect(take([...tossed(sword, foe)], [{ ...inDiscard, strength: '-2' }])).toEqual(['77 +2/+2']);
  });

  it('ends with the battle, with Undo, and when the card goes back', () => {
    const log = [move(foe), move(sword), ...tossed(sword, foe)];
    expect(take([...log, act('BATTLE_END', { cards: [] })], [foe, inDiscard])).toEqual([]);
    expect(take(log, [foe, sword])).toEqual([]);
    const undone = log.slice(2).map(({ actionType, payload }) => ({ actionType, payload }));
    expect(take([...log, act('UNDO', { undone })], [foe, inDiscard])).toEqual([]);
  });

  it('leaves the ability of the tossed card unused', () => {
    const h = hero('h');
    const negator = enh('12', YOU, 'EE', { specialAbility: 'Negate all good cards in battle.' });
    const log = [move(h), move(foe), move(negator)];
    expect(preventsInBattle(log, [h, foe, negator], ME).hits.has('h')).toBe(true);
    expect(preventsInBattle([...log, ...tossed(negator, foe)], [h, foe, { ...negator, zone: 'discard' }], ME).hits.has('h')).toBe(false);
  });
});

describe('the throw', () => {
  const pose = (ms: number, power = 0.8) => tossPose(ms, { x: 0, y: 0 }, { x: 300, y: 0 }, { x: 800, y: 0 }, 80, power);
  it('ducks, flies up at the viewer, slams on the character, and ends on the pile', () => {
    expect(pose(0)).toMatchObject({ x: 0, y: 0, size: 1 });
    expect(pose(165)).toMatchObject({ lift: 0, fallen: 0 });
    expect(pose(165).size).toBeLessThan(0.95);
    expect(pose(365).size).toBeGreaterThan(1.6);
    expect(pose(TOSS_HIT_MS)).toMatchObject({ x: 340, y: 0, fallen: 0 });
    const end = pose(TOSS_MS);
    expect(end).toMatchObject({ x: 800, y: 0, size: 1, lift: 0, fallen: 1 });
    expect(end.turn).toBeCloseTo(0);
  });
  it('never turns over, and never jumps', () => {
    for (const power of [tossPower(0), tossPower(null), tossPower(12)]) for (let ms = 0; ms < TOSS_MS; ms += 5) {
      const [a, b] = [pose(ms, power), pose(ms + 5, power)];
      expect(Math.abs(a.turn)).toBeLessThan(12);
      expect(Math.hypot(a.x - b.x, a.y - b.y), `${ms} ms`).toBeLessThan(20);
      // The slam is fast, and squashes the card a little.
      expect(Math.abs(a.size - b.size), `${ms} ms`).toBeLessThan(0.11);
    }
  });
  it('leaves the cards it shook at rest', () => {
    const { x, y, turn, size } = knockPose(KNOCK_MS, { x: 1, y: 0 }, 1);
    expect(Math.abs(x) + Math.abs(y) + Math.abs(turn) + Math.abs(size - 1)).toBeLessThan(0.05);
    expect(hopPose(KNOCK_MS, 1).y).toBeCloseTo(0);
    expect([3, 4].map((s) => hops(tossPower(s)))).toEqual([false, true]);
  });
});
