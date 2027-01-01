import { describe, expect, it } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { answersOnTable, asksFor, optionsOver, usedByNote, woesOver, WOES_NOTE } from '../asks';
import { preventsInBattle, type LoggedAction } from '../preventNext';
import type { TableCard } from '../tableCard';

const ME = '1';
const YOU = '2';
type Logged = LoggedAction;

function card(id: string, name: string, ownerId: string, over: Partial<TableCard> = {}): TableCard {
  const c = CARDS.find((x) => x.name === name);
  if (!c) throw new Error(`No card "${name}"`);
  return { id, name, img: c.imgFile, ownerId, zone: 'battle', type: c.type, alignment: c.alignment, specialAbility: c.specialAbility,
    brigade: c.brigade, strength: c.strength, toughness: c.toughness, identifier: c.identifier, reference: c.reference, notes: '', ...over };
}
let nextId = 1n;
const act = (actionType: string, payload: object, playerId = ME): Logged => ({
  id: nextId++, playerId: BigInt(playerId), actionType, payload: JSON.stringify(payload), timestamp: { microsSinceUnixEpoch: nextId * 10_000_000n },
});
const move = (c: TableCard, to = 'battle', from = 'hand') => act('MOVE_CARD', { cardInstanceId: c.id, cardName: c.name, cardImgFile: c.img, from, to }, c.ownerId);
const note = (id: string, text: string, by = ME) => act('SET_NOTE', { cardInstanceId: id, note: text, previousNote: '' }, by);

const ask = (actions: Logged[], cards: TableCard[], { me = ME, attacker = ME as string | null, phase = 'battle', myTurn = true } = {}) => {
  const now = preventsInBattle(actions, cards, attacker ?? undefined);
  return asksFor({ actions, cards, attackerOwnerId: attacker ?? undefined, handSizes: new Map(), me, now, phase, myTurn });
};
const listed = (asks: ReturnType<typeof ask>) => asks.map((a) => `${a.negate ? `${a.card.name.replace(/ \(.*/, '')}: ` : ''}${a.text}: ${(a.answers?.map((x) => x.label) ?? answersOnTable(a).map((c) => c.id)).join(', ')}`);

const plainHero = (id: string, over: Partial<TableCard> = {}) => card(id, 'Caleb (FoM)', ME, { name: id, img: id, specialAbility: 'Draw 1.', ...over });
const foe = (id: string, over: Partial<TableCard> = {}) => card(id, 'Naaman', YOU, { name: id, img: id, specialAbility: 'Discard a Hero.', ...over });

describe('"Negate an evil card"', () => {
  const chariots = card('chariots', 'Angel Chariots (Roots)', ME);
  const hero = plainHero('hero');

  it('lists only what it would do something to', () => {
    const cards = [hero, foe('evil'), foe('blank', { specialAbility: '' }), foe('firm', { specialAbility: 'Draw 1. Cannot be negated.' }), foe('ignored', { specialAbility: 'Draw 1. Cannot be prevented.' }),
      foe('home', { zone: 'territory' }), foe('tc', { zone: 'territory', cardClass: 'Territory' }), foe('artifact', { type: 'Artifact', zone: 'territory' }), foe('off', { type: 'Fortress', zone: 'territory', faceDown: true }),
      foe('fort', { type: 'Fortress', zone: 'territory', alignment: 'Evil' }), plainHero('mine'), chariots];
    const log = cards.filter((c) => c.zone === 'battle').map((c) => move(c));
    // "Cannot be prevented" does not help against a negate that comes later.
    expect(listed(ask(log, cards))).toEqual(['Angel Chariots: Choose an evil card to negate: evil, ignored, home, tc, fort']);
    // The other player is not asked.
    expect(ask(log, cards, { me: YOU })).toEqual([]);
  });

  it('asks again after Undo', () => {
    const cards = [hero, foe('evil'), chariots];
    const log = cards.map((c) => move(c));
    const negate = act('NEGATE', { cardInstanceId: 'evil' });
    expect(ask([...log, negate], cards)).toEqual([]);
    expect(ask([...log, negate, act('UNDO', { undone: [{ actionType: 'NEGATE', payload: negate.payload }] })], cards)).toHaveLength(1);
  });

  it('knows which cards in the battle cannot be negated', () => {
    const cards = [hero, foe('evil'), foe('firm', { specialAbility: 'Draw 1. Cannot be negated.' }), foe('done', { notes: 'Negated' }), chariots];
    expect(ask(cards.map((c) => move(c)), cards)[0].negate!.firm).toEqual(['firm']);
  });

  it('is done after one pick, and after the battle', () => {
    const cards = [hero, foe('evil'), foe('other'), chariots];
    const log = cards.map((c) => move(c));
    expect(ask(log, cards)).toHaveLength(1);
    const picked = [...log, act('NEGATE', { cardInstanceId: 'evil', previousNote: '' })];
    expect(ask(picked, cards.map((c) => (c.id === 'evil' ? { ...c, notes: 'Negated' } : c)))).toEqual([]);
    expect(ask(log, cards, { attacker: null })).toEqual([]);
  });

  it('asks as often as its X says', () => {
    const joel = (id = 'joel') => card(id, 'Joel (PoC)', ME);
    const foes = [foe('evil'), foe('other'), foe('third')];
    const negated = (cards: TableCard[], ids: string[]) => ask([...cards.map((c) => move(c)), ...ids.map((id) => act('NEGATE', { cardInstanceId: id, previousNote: '' }))],
      cards.map((c) => (ids.includes(c.id) ? { ...c, notes: 'Negated' } : c)));
    // X = # of your minor prophets: himself, or one more.
    expect(negated([...foes, joel()], [])).toHaveLength(1);
    expect(negated([...foes, joel()], ['evil'])).toEqual([]);
    const second = card('second', 'Joel (PoC)', ME, { zone: 'territory' });
    expect(ask([...foes, joel()].map((c) => move(c)).concat(act('NEGATE', { cardInstanceId: 'evil', previousNote: '' })),
      [{ ...foes[0], notes: 'Negated' }, ...foes.slice(1), joel(), second])).toHaveLength(1);
  });

  it('asks twice for "Select up to 2", and leaves out the first pick', () => {
    const two = card('two', 'Potential in the Land', ME);
    const cards = [hero, foe('evil'), foe('other'), two];
    const log = [...cards.map((c) => move(c)), act('NEGATE', { cardInstanceId: 'evil', previousNote: '' })];
    expect(listed(ask(log, cards.map((c) => (c.id === 'evil' ? { ...c, notes: 'Negated' } : c))))).toEqual(['Potential in the Land: Choose an evil or neutral card to negate: other']);
  });

  it('does not ask for a card that is itself negated, or when its condition fails', () => {
    const cards = [hero, foe('evil'), foe('stop', { specialAbility: 'Negate good Enhancements.' }), chariots];
    expect(ask(cards.map((c) => move(c)), cards)).toEqual([]);
    const ahimaaz = card('ahimaaz', 'Ahimaaz (FoM)', ME);
    expect(ask([move(foe('evil')), move(ahimaaz)], [foe('evil'), ahimaaz])).toEqual([]);
    const david = card('david', 'Caleb (FoM)', ME, { name: 'David', img: 'david' });
    expect(ask([move(foe('evil')), move(david), move(ahimaaz)], [foe('evil'), david, ahimaaz])).toHaveLength(1);
  });

  it('"The last good card played" is only that one', () => {
    const sin = card('sin', "Achan's Sin (I)", YOU);
    const cards = [plainHero('one'), plainHero('two'), foe('evil'), sin];
    expect(listed(ask(cards.map((c) => move(c)), cards, { me: YOU }))).toEqual(["Achan's Sin: Choose the last good card to negate: two"]);
  });
});

// Tim's game, 31 Dec 2026: The Fire Speaker asked to negate a Lost Soul drawn long after it came in.
describe('a pick belongs to the moment its card is played', () => {
  const fire = card('fire', 'The Fire Speaker', ME);
  const annunciation = card('annunciation', 'The Annunciation (GoC)', ME);
  const outsiders = card('outsiders', 'Outsiders (Black/Gold) (RoJ AB)', YOU);
  const crowds = card('crowds', 'Lost Soul "Crowds" [Luke 5:15] [2025 - Worker]', YOU, { zone: 'land-of-bondage' });
  const start = move(fire);
  const block = move(outsiders, 'battle', 'territory');
  const drawn = move(crowds, 'land-of-bondage', 'deck');

  it('does not offer what came later', () => {
    const home = { ...outsiders, zone: 'territory' };
    // It was in the Territory, and a negate would still be on it when it enters battle.
    expect(listed(ask([start], [fire, home]))).toEqual(['The Fire Speaker: Choose an evil or neutral card to negate: outsiders']);
    expect(ask([start, block], [fire, outsiders])).toEqual([]);
    expect(listed(ask([start, drawn], [fire, home, crowds]))).toEqual(['The Fire Speaker: Choose an evil or neutral card to negate: outsiders']);
    expect(ask([start, block, drawn, move(annunciation)], [fire, outsiders, crowds, annunciation])).toEqual([]);
    // It was there already.
    expect(listed(ask([drawn, start], [fire, home, crowds]))).toEqual(['The Fire Speaker: Choose an evil or neutral card to negate: outsiders, crowds']);
  });

  it('is over once the battle goes on, but not when a Hero joins', () => {
    const soul = { ...crowds };
    const cards = [fire, soul];
    const band = plainHero('band');
    expect(ask([start, move(band)], [...cards, band])).toHaveLength(1);
    expect(ask([start, block], [...cards, outsiders])).toEqual([]);
    const plain = card('plain', 'Caleb (FoM)', ME, { name: 'plain', img: 'plain', type: 'GE', specialAbility: 'Draw 1.' });
    expect(ask([start, move(plain)], [...cards, plain])).toEqual([]);
  });

  it('goes by its condition at that moment', () => {
    const ahimaaz = card('ahimaaz', 'Ahimaaz (FoM)', ME);
    const david = card('david', 'Caleb (FoM)', ME, { name: 'David', img: 'david' });
    const evil = foe('evil');
    expect(ask([move(evil), move(ahimaaz), move(david)], [evil, ahimaaz, david])).toEqual([]);
  });

  it('holds for Three Woes too', () => {
    const woes = card('woes', 'Three Woes (RoJ)', ME, { zone: 'territory', chosenSide: 'good' });
    const quiet = { attacker: null, phase: 'preparation' };
    const played = move(woes, 'territory');
    expect(ask([played, drawn], [woes, crowds], quiet)).toHaveLength(1);
    const later = move(crowds, 'land-of-bondage', 'deck');
    expect(ask([played, later], [woes, crowds], quiet)).toEqual([]);
  });
});

describe('who used an Enhancement', () => {
  const thief = foe('Thief A', { identifier: 'Thief' });
  const king = foe('King B', { identifier: 'King' });
  const guard = plainHero('guard', { specialAbility: 'Negate evil Enhancements.' });
  const spear = foe('spear', { type: 'EE', specialAbility: 'Discard a Hero. Cannot be prevented if used by a thief.' });
  const cards = [guard, thief, king, spear];
  const log = cards.map((c) => move(c));

  it('asks when it changes the result, and then knows', () => {
    expect(preventsInBattle(log, cards, ME).hits.get('spear')?.result).toBe('maybe');
    expect(listed(ask(log, cards, { me: YOU }))).toEqual(['Who used it?: Thief A, King B']);
    for (const [user, result] of [['Thief A', 'resisted'], ['King B', 'stopped']]) {
      const told = [...log, note('spear', usedByNote(user), YOU)];
      const after = cards.map((c) => (c.id === 'spear' ? { ...c, notes: usedByNote(user) } : c));
      expect(preventsInBattle(told, after, ME).hits.get('spear')?.result).toBe(result);
      expect(ask(told, after, { me: YOU })).toEqual([]);
    }
  });

  it('does not ask when all of them are thieves, or nothing would negate it', () => {
    const both = [guard, thief, { ...king, identifier: 'Thief' }, spear];
    expect(ask(both.map((c) => move(c)), both, { me: YOU })).toEqual([]);
    const calm = [plainHero('calm'), thief, king, spear];
    expect(ask(calm.map((c) => move(c)), calm, { me: YOU })).toEqual([]);
  });
});

it('asks good or evil of a two-sided Enhancement only when it matters', () => {
  const sword = card('sword', 'Philosophy (Roots)', ME);
  const both = [plainHero('hero'), foe('traitor', { ownerId: ME }), foe('stop', { specialAbility: 'Negate good Enhancements.' }), sword];
  const log = both.map((c) => move(c));
  expect(listed(ask(log, both))).toContain('Played as good or evil?: Good, Evil');
  expect(preventsInBattle([...log, note('sword', 'Played as good')], both, ME).hits.get('sword')?.result).toBe('stopped');
  expect(preventsInBattle([...log, note('sword', 'Played as evil')], both, ME).hits.get('sword')).toBeUndefined();
  const calm = both.filter((c) => c.id !== 'stop');
  expect(ask(calm.map((c) => move(c)), calm).filter((a) => a.answers)).toEqual([]);
});

describe('Three Woes', () => {
  const woes = card('woes', 'Three Woes (RoJ)', ME, { zone: 'territory' });
  const good: TableCard = { ...woes, chosenSide: 'good' };
  const evil: TableCard = { ...woes, chosenSide: 'evil' };
  const theirs = foe('fort', { type: 'Fortress', zone: 'territory' });
  const calf = foe('calf', { type: 'Artifact', zone: 'territory' });
  const cards = [woes, theirs, calf];
  const played = move(woes, 'territory');
  const quiet = { attacker: null, phase: 'preparation' };

  it('waits for good or evil, then lists a card of a different alignment', () => {
    expect(listed(ask([played], cards, quiet))).toEqual([]);
    const asGood = [good, theirs, calf];
    expect(listed(ask([played], asGood, quiet))).toEqual(['Three Woes: Choose an evil or neutral card to negate: fort, calf']);
    const asEvil = [evil, theirs, calf];
    expect(listed(ask([played], asEvil, quiet))).toEqual(['Three Woes: Choose a good or neutral card to negate: calf']);
  });

  it('lists a character in a territory, and still negates it in the battle', () => {
    const home = foe('home', { zone: 'territory' });
    const all = [good, home, foe('blank', { zone: 'territory', specialAbility: '' })];
    expect(listed(ask([played], all, quiet))).toEqual(['Three Woes: Choose an evil or neutral card to negate: home']);
    const inBattle = foe('home', { specialAbility: 'Negate Heroes.', notes: WOES_NOTE });
    const hero = plainHero('hero');
    const log = [played, note('home', WOES_NOTE), move(hero), move(inBattle, 'battle', 'territory')];
    expect(preventsInBattle(log, [all[0], inBattle, hero], ME).hits.get('hero')).toBeUndefined();
    const plain = { ...inBattle, notes: '' };
    expect(preventsInBattle([move(hero), move(plain)], [plain, hero], ME).hits.get('hero')?.result).toBe('stopped');
  });

  it('asks again each upkeep, and the old one ends after a round', () => {
    const put = note('fort', WOES_NOTE);
    const log = [played, put];
    const after = [good, { ...theirs, notes: WOES_NOTE }, calf];
    const theirTurn = [...log, act('END_TURN', { newTurn: '1' })];
    const myNext = [...theirTurn, act('END_TURN', { newTurn: '2' }, YOU)];
    expect(ask(log, after, quiet)).toEqual([]);
    expect(ask(theirTurn, after, { ...quiet, myTurn: false, phase: 'upkeep' })).toEqual([]);
    expect(listed(ask(myNext, after, { ...quiet, phase: 'upkeep' }))).toEqual(['Three Woes: Choose an evil or neutral card to negate: calf']);
    const over = (actions: Logged[], phase: string, me = ME) => woesOver({ actions, cards: after, me, phase });
    expect(over(theirTurn, 'battle')).toEqual([]);
    expect(over(myNext, 'draw')).toEqual([]);
    expect(over(myNext, 'upkeep')).toEqual(['fort']);
    expect(over(myNext, 'upkeep', YOU)).toEqual([]);
  });
});

// Tim, 31 Dec 2026: "Moving characters into battle that negate things is still a bit buggy."
describe('a character that negates as it enters battle', () => {
  const fire = card('fire', 'The Fire Speaker', ME);
  const evil = foe('evil');
  const all = [evil, fire];
  const inBattle = [move(evil), move(fire)];
  const home = move(fire, 'territory', 'battle');
  const negated = [{ ...evil, notes: 'Negated' }, fire];

  it('goes out and in again: one question, for the last time it came in', () => {
    const again = move(fire, 'battle', 'territory');
    const log = [...inBattle, home, again];
    expect(ask(log, all).map((a) => a.key)).toEqual([`pick:fire:${again.id}`]);
    expect(ask([...log, act('NEGATE', { cardInstanceId: 'evil' })], negated)).toEqual([]);
  });

  it('says when it came in, so that a negate never puts it back out', () => {
    expect(ask(inBattle, all)[0].negate!.since).toBe(inBattle[1].id);
  });

  it('is done when the other player marks their own card, unless they take it off again', () => {
    const marked = [...inBattle, note('evil', 'Negated', YOU)];
    expect(ask(marked, negated)).toEqual([]);
    const slip = act('SET_NOTE', { cardInstanceId: 'evil', note: '', previousNote: 'Negated' }, YOU);
    expect(ask([...marked, slip], all)).toHaveLength(1);
    // Marking a card that is not theirs has nothing to do with this one.
    const mine = plainHero('mine');
    expect(ask([move(mine), ...inBattle, note('mine', 'Negated', YOU)], [mine, ...all])).toHaveLength(1);
  });

  it('asks nothing once the battle is won or lost', () => {
    expect(ask([...inBattle, act('RESOLVE_BATTLE', {})], all)).toEqual([]);
  });

  it('reads "Negate opponent’s card" and "the special ability of one Hero in battle"', () => {
    const hero = plainHero('hero');
    for (const name of ['The Obstinate Pharisee (GoC)', 'Spirit of Doubt']) {
      const blocker = card('blocker', name, YOU);
      const [only] = ask([move(hero), move(blocker)], [hero, blocker], { me: YOU });
      expect(answersOnTable(only).map((c) => c.id), name).toEqual(['hero']);
    }
  });
});

describe('"You may … to negate evil cards"', () => {
  const lazarus = card('lazarus', 'Lazarus, the Called / Lazarus of Bethany (GoC)', ME);
  const evil = foe('evil');
  const all = [lazarus, evil];
  const log = [move(lazarus), move(evil)];
  const result = (actions: Logged[], cards = all) => preventsInBattle(actions, cards, ME).hits.get('evil')?.result;

  it('asks its own player, and goes by the answer', () => {
    expect(result(log)).toBe('maybe');
    expect(listed(ask(log, all))).toEqual(['Negate evil cards?: Yes, No']);
    expect(ask(log, all, { me: YOU })).toEqual([]);
    for (const [said, comes] of [['Negate used', 'stopped'], ['Negate not used', undefined]] as const) {
      const told = [...log, note('lazarus', said)];
      expect(result(told)).toBe(comes);
      expect(ask(told, all)).toEqual([]);
    }
  });

  it('asks again when it comes in again', () => {
    const again = [...log, note('lazarus', 'Negate used'), move(lazarus, 'territory', 'battle'), move(lazarus, 'battle', 'territory')];
    expect(result(again)).toBe('maybe');
    expect(ask(again, all)).toHaveLength(1);
  });

  it('needs no answer when the table sees it: "convert this card to meek to"', () => {
    const mary = card('mary', 'Mary, the Restored / Mary Magdalene (GoC)', ME);
    const cards = [mary, evil];
    const came = [move(evil), move(mary)];
    expect(ask(came, cards)).toHaveLength(1);
    const meek = [...came, act('MEEK', { cardInstanceId: 'mary' })];
    const turned = [{ ...mary, isMeek: true }, evil];
    expect(result(meek, turned)).toBe('stopped');
    expect(ask(meek, turned)).toEqual([]);
  });

  it('takes the answer off after the battle, each player their own', () => {
    const noted = [{ ...lazarus, notes: 'Negate used' }, { ...evil, notes: 'Negate not used' }, { ...evil, id: 'other', notes: 'Used by Caleb' }];
    expect(optionsOver({ cards: noted, attackerOwnerId: ME, me: ME })).toEqual([]);
    expect(optionsOver({ cards: noted, attackerOwnerId: undefined, me: ME })).toEqual(['lazarus']);
    expect(optionsOver({ cards: noted, attackerOwnerId: undefined, me: YOU })).toEqual(['evil']);
  });
});
