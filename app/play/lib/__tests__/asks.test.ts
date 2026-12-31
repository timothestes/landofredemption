import { describe, expect, it } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { asksFor, usedByNote, woesOver, WOES_NOTE } from '../asks';
import { preventsInBattle, type LoggedAction } from '../preventNext';
import type { TableCard } from '../tableCard';

const ME = '1';
const YOU = '2';
type Logged = LoggedAction & { turnNumber: bigint };

function card(id: string, name: string, ownerId: string, over: Partial<TableCard> = {}): TableCard {
  const c = CARDS.find((x) => x.name === name);
  if (!c) throw new Error(`No card "${name}"`);
  return { id, name, img: c.imgFile, ownerId, zone: 'battle', type: c.type, alignment: c.alignment, specialAbility: c.specialAbility,
    brigade: c.brigade, strength: c.strength, toughness: c.toughness, identifier: c.identifier, reference: c.reference, notes: '', ...over };
}
let nextId = 1n;
const act = (actionType: string, payload: object, playerId = ME, turnNumber = 5n): Logged => ({
  id: nextId++, playerId: BigInt(playerId), actionType, payload: JSON.stringify(payload), turnNumber, timestamp: { microsSinceUnixEpoch: nextId * 10_000_000n },
});
const move = (c: TableCard, to = 'battle', from = 'hand') => act('MOVE_CARD', { cardInstanceId: c.id, cardName: c.name, cardImgFile: c.img, from, to }, c.ownerId);
const note = (id: string, text: string, by = ME, turn = 5n) => act('SET_NOTE', { cardInstanceId: id, note: text, previousNote: '' }, by, turn);

const ask = (actions: Logged[], cards: TableCard[], { me = ME, attacker = ME as string | null, phase = 'battle', turnNumber = 5n, myTurn = true } = {}) => {
  const now = preventsInBattle(actions, cards, attacker ?? undefined);
  return asksFor({ actions, cards, attackerOwnerId: attacker ?? undefined, handSizes: new Map(), me, now, phase, turnNumber, myTurn });
};
const listed = (asks: ReturnType<typeof ask>) => asks.map((a) => `${a.text}: ${(a.negate?.cards.map((c) => c.id) ?? a.answers!.map((x) => x.label)).join(', ')}`);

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
    expect(listed(ask(log, cards))).toEqual(['Angel Chariots: negate an evil card: evil, ignored, tc, fort']);
    // The other player is not asked.
    expect(ask(log, cards, { me: YOU })).toEqual([]);
  });

  it('is done after one pick, and after the battle', () => {
    const cards = [hero, foe('evil'), foe('other'), chariots];
    const log = cards.map((c) => move(c));
    expect(ask(log, cards)).toHaveLength(1);
    const picked = [...log, act('NEGATE', { cardInstanceId: 'evil', previousNote: '' })];
    expect(ask(picked, cards.map((c) => (c.id === 'evil' ? { ...c, notes: 'Negated' } : c)))).toEqual([]);
    expect(ask(log, cards, { attacker: null })).toEqual([]);
  });

  it('asks twice for "Select up to 2", and leaves out the first pick', () => {
    const two = card('two', 'Potential in the Land', ME);
    const cards = [hero, foe('evil'), foe('other'), two];
    const log = [...cards.map((c) => move(c)), act('NEGATE', { cardInstanceId: 'evil', previousNote: '' })];
    expect(listed(ask(log, cards.map((c) => (c.id === 'evil' ? { ...c, notes: 'Negated' } : c))))).toEqual(['Potential in the Land: negate an evil or neutral card: other']);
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
    expect(listed(ask(cards.map((c) => move(c)), cards, { me: YOU }))).toEqual(["Achan's Sin: negate the last good card: two"]);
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
    expect(listed(ask(log, cards, { me: YOU }))).toEqual(['Who used spear?: Thief A, King B']);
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
  expect(listed(ask(log, both))).toContain('Philosophy was played as: Good, Evil');
  expect(preventsInBattle([...log, note('sword', 'Played as good')], both, ME).hits.get('sword')?.result).toBe('stopped');
  expect(preventsInBattle([...log, note('sword', 'Played as evil')], both, ME).hits.get('sword')).toBeUndefined();
  const calm = both.filter((c) => c.id !== 'stop');
  expect(ask(calm.map((c) => move(c)), calm).filter((a) => a.answers)).toEqual([]);
});

describe('Three Woes', () => {
  const woes = card('woes', 'Three Woes (RoJ)', ME, { zone: 'territory' });
  const theirs = foe('fort', { type: 'Fortress', zone: 'territory' });
  const calf = foe('calf', { type: 'Artifact', zone: 'territory' });
  const cards = [woes, theirs, calf];
  const played = move(woes, 'territory');
  const quiet = { attacker: null, phase: 'preparation' };

  it('first good or evil, then a card of a different alignment', () => {
    expect(listed(ask([played], cards, quiet))).toEqual(['Three Woes is: Good, Evil']);
    const good = [{ ...woes, notes: 'Good' }, theirs, calf];
    expect(listed(ask([played, note('woes', 'Good')], good, quiet))).toEqual(['Three Woes: negate an evil or neutral card: fort, calf']);
    const evil = [{ ...woes, notes: 'Evil' }, theirs, calf];
    expect(listed(ask([played, note('woes', 'Evil')], evil, quiet))).toEqual(['Three Woes: negate a good or neutral card: calf']);
  });

  it('asks again each upkeep, and the old one ends after a round', () => {
    const put = note('fort', WOES_NOTE);
    const log = [played, note('woes', 'Good'), put];
    const after = [{ ...woes, notes: 'Good' }, { ...theirs, notes: WOES_NOTE }, calf];
    expect(ask(log, after, quiet)).toEqual([]);
    expect(ask(log, after, { ...quiet, turnNumber: 6n, myTurn: false, phase: 'upkeep' })).toEqual([]);
    expect(listed(ask(log, after, { ...quiet, turnNumber: 7n, phase: 'upkeep' }))).toEqual(['Three Woes: negate an evil or neutral card: calf']);
    const over = (turnNumber: bigint, phase: string, me = ME) => woesOver({ actions: log, cards: after, me, phase, turnNumber });
    expect(over(6n, 'battle')).toEqual([]);
    expect(over(7n, 'draw')).toEqual([]);
    expect(over(7n, 'upkeep')).toEqual(['fort']);
    expect(over(7n, 'upkeep', YOU)).toEqual([]);
  });
});
