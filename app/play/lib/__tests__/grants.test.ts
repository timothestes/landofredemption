import { describe, expect, it } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { preventsInBattle, type LoggedAction } from '../preventNext';
import type { TableCard } from '../tableCard';

const ME = '1';
const YOU = '2';

function card(id: string, name: string, ownerId: string, zone = 'battle', over: Partial<TableCard> = {}): TableCard {
  const c = CARDS.find((x) => x.name === name);
  if (!c) throw new Error(`No card "${name}"`);
  return { id, name, img: c.imgFile, ownerId, zone, type: c.type, alignment: c.alignment, specialAbility: c.specialAbility,
    brigade: c.brigade, strength: c.strength, toughness: c.toughness, identifier: c.identifier, reference: c.reference, notes: '', ...over };
}
let nextId = 1n;
const move = (c: TableCard, to = 'battle', from = 'hand'): LoggedAction => ({
  id: nextId++, playerId: 1n, actionType: 'MOVE_CARD', payload: JSON.stringify({ cardInstanceId: c.id, cardName: c.name, cardImgFile: c.img, from, to }),
  timestamp: { microsSinceUnixEpoch: nextId * 10_000_000n },
});
/** I attack; `played` go to battle in this order, `others` lie on the table. */
const fight = (played: TableCard[], others: TableCard[] = []) => preventsInBattle(played.map((c) => move(c)), [...played, ...others], ME).hits;

describe('cards that give others "cannot be negated, prevented or interrupted"', () => {
  // "Negate Heroes": before and after what it negates.
  const hophni = card('hophni', 'Hophni, the Profane', YOU);
  const plain = (id: string, over: Partial<TableCard> = {}) => ({ ...card(id, 'Caleb (FoM)', ME), specialAbility: 'Draw 1.', ...over });

  it("Ram's Horn: good priests cannot be prevented, but a later negate reaches them", () => {
    const horn = card('horn', "Ram's Horn [RR2]", ME, 'territory');
    const priest = plain('priest', { identifier: 'Priest' });
    expect(fight([hophni, priest], [horn]).get('priest')).toMatchObject({ result: 'resisted', savedBy: 'horn' });
    expect(fight([priest, hophni], [horn]).get('priest')?.result).toBe('stopped');
    expect(fight([hophni, plain('other', { reference: 'Mark 1:1' })], [horn]).get('other')?.result).toBe('stopped');
    // Face down, it is not active.
    expect(fight([hophni, priest], [{ ...horn, faceDown: true }]).get('priest')?.result).toBe('stopped');
  });

  it('counts from when the card is played, not later (REG 11.1)', () => {
    const deborah = card('deborah', 'Deborah', ME);
    const barak = card('barak', 'Barak', ME, 'battle', { specialAbility: 'Draw 1.' });
    expect(fight([deborah, barak, hophni]).get('barak')).toMatchObject({ result: 'resisted', savedBy: 'deborah' });
    expect(fight([barak, deborah, hophni]).get('barak')?.result).toBe('stopped');
  });

  it('goes on after the card that gives it has left the battle (REG 11.1, Modifiers)', () => {
    const deborah = card('deborah', 'Deborah', ME);
    const barak = card('barak', 'Barak', ME, 'battle', { specialAbility: 'Draw 1.' });
    const gone = { ...deborah, zone: 'discard' };
    const log = [move(deborah), move(deborah, 'discard', 'battle'), move(barak), move(hophni)];
    expect(preventsInBattle(log, [gone, barak, hophni], ME).hits.get('barak')).toMatchObject({ result: 'resisted', savedBy: 'deborah' });
    // An Artifact or Fortress stops as it leaves.
    const horn = card('horn', "Ram's Horn [RR2]", ME, 'territory');
    const priest = plain('priest', { identifier: 'Priest' });
    const without = [move(hophni), move(horn, 'discard', 'territory'), move(priest)];
    expect(preventsInBattle(without, [hophni, priest, { ...horn, zone: 'discard' }], ME).hits.get('priest')?.result).toBe('stopped');
  });

  it('goes on when the card that gives it converts to meek in battle, but not when it came in meek', () => {
    // "If blocked from hand, good Gospel Enhancements cannot be negated"
    const mary = card('mary', 'Mary, Mother of James / Mary, the Caregiver (GoC)', ME);
    const gospel = { ...plain('ge', { type: 'GE', reference: 'Mark 1:1' }) };
    const evil = card('evil', 'Hophni, the Profane', YOU, 'battle', { specialAbility: 'Negate good Enhancements.' });
    const meek: LoggedAction = { ...move(mary), actionType: 'MEEK' };
    const hit = (log: LoggedAction[], over: Partial<TableCard>) => preventsInBattle(log, [{ ...mary, ...over }, gospel, evil], ME).hits.get('ge')?.result;
    expect(hit([move(mary), move(evil), move(gospel)], {})).toBe('resisted');
    expect(hit([move(mary), move(evil, 'battle', 'territory'), move(gospel)], {})).toBe('stopped');
    // Played before the block: then it does not have the modifier.
    expect(hit([move(mary), move(gospel), move(evil)], {})).toBe('stopped');
    expect(hit([move(mary), move(evil), meek, move(gospel)], { isMeek: true })).toBe('resisted');
    expect(hit([meek, move(mary), move(evil), move(gospel)], { isMeek: true })).toBe('stopped');
    expect(hit([meek, move(mary), move(mary, 'discard', 'battle'), move(gospel), move(evil)], { zone: 'discard' })).toBe('stopped');
  });

  it('Flesh Feeders: it and its N.T. Enhancements, only when it blocked from hand', () => {
    const hushai = card('hushai', 'Hushai, the Archite [RR2]', ME, 'battle', { specialAbility: 'Negate evil cards.' });
    const feeders = card('feeders', 'Flesh Feeders', YOU);
    const evil = (id: string, reference: string) => card(id, 'Reap the Whirlwind', YOU, 'battle', { specialAbility: 'Discard a Hero.', reference });
    const [nt, ot] = [evil('nt', 'Mark 1:1'), evil('ot', 'Genesis 1:1')];
    const results = (log: LoggedAction[], cards: TableCard[]) =>
      Object.fromEntries([...preventsInBattle(log, cards, ME).hits].map(([id, h]) => [id, h.result]));
    const cards = [hushai, feeders, nt, ot];
    expect(results([move(hushai), move(feeders), move(nt), move(ot)], cards)).toEqual({ feeders: 'resisted', nt: 'resisted', ot: 'stopped' });
    expect(results([move(hushai), move(feeders, 'battle', 'territory'), move(nt), move(ot)], cards)).toEqual({ feeders: 'stopped', nt: 'stopped', ot: 'stopped' });
    // Banded in after an Enhancement was played, it does not block (REG 11.1, Block). Banded in at once, it does.
    const first = card('first', 'The Rab-saris (LoC)', YOU, 'battle', { specialAbility: '' });
    const early = [move(hushai), move(first, 'battle', 'territory'), move(feeders)];
    expect(results(early, [hushai, first, feeders]).feeders).toBe('resisted');
    expect(results([move(hushai), move(first, 'battle', 'territory'), move(ot), move(feeders)], [hushai, first, ot, feeders]).feeders).toBe('stopped');
  });

  it('The Rab-saris cannot be negated, and maybe those beside him', () => {
    const hushai = card('hushai', 'Hushai, the Archite [RR2]', ME, 'battle', { specialAbility: 'Negate evil cards.' });
    const [saris, other] = [card('saris', 'The Rab-saris (LoC)', YOU), card('other', 'Flesh Feeders', YOU, 'battle', { specialAbility: 'Draw 1.' })];
    const hits = fight([hushai, saris, other]);
    expect(hits.get('saris')?.result).toBe('resisted');
    expect(hits.get('other')?.result).toBe('maybe');
  });

  it('is given even by a card that is negated (Discord, November 8, 2025)', () => {
    const deborah = card('deborah', 'Deborah', ME);
    const barak = card('barak', 'Barak', ME, 'battle', { specialAbility: 'Draw 1.' });
    const hits = fight([hophni, deborah, barak]);
    expect(hits.get('barak')?.result).toBe('resisted');
  });

  it('"Enhancements used by this Hero cannot be interrupted" helps only against what comes later', () => {
    const amariah = card('amariah', 'Amariah the High Priest', ME);
    const ge = { ...plain('ge'), type: 'GE', specialAbility: 'Draw 2.' };
    const stop = { ...card('stop', 'Hophni, the Profane', YOU), specialAbility: 'Negate good Enhancements.' };
    expect(fight([amariah, ge, stop]).get('ge')?.result).toBe('resisted');
    expect(fight([amariah, stop, ge]).get('ge')?.result).toBe('stopped');
  });

  describe('Golgotha', () => {
    const golgotha = card('golgotha', 'Golgotha (GoC)', YOU, 'land-of-bondage');
    const evil = (id: string): TableCard => ({ ...card(id, 'Naaman', YOU), type: 'EE', specialAbility: 'Discard a Hero.', name: id, img: id });
    const guard = { ...plain('guard'), specialAbility: 'Negate evil Enhancements.' };
    const romans = { ...card('roman', 'Naaman', YOU), specialAbility: '', reference: 'Matthew 27:1' };

    it('saves the first evil Enhancement of each battle used by an N.T. character', () => {
      const hits = fight([guard, romans, evil('first'), evil('second')], [golgotha]);
      expect(hits.get('first')).toMatchObject({ result: 'resisted', savedBy: 'golgotha' });
      expect(hits.get('second')?.result).toBe('stopped');
    });

    it('but not one used by an O.T. character', () => {
      expect(fight([guard, { ...romans, reference: 'II Kings 5:1' }, evil('first')], [golgotha]).get('first')?.result).toBe('stopped');
    });
  });
});

describe('a Fortress that works "while occupied"', () => {
  const at = { x: 0.5, y: 0.1 };
  const hero = { ...card('hero', 'Caleb (FoM)', ME), specialAbility: 'Draw 1.' };
  const tower = card('tower', 'Tower of Thebez', YOU, 'territory', { at });
  const jabin = (where: { x: number; y: number }) => card('jabin', 'Sisera, the Commander (Roots)', YOU, 'territory', { at: where, brigade: 'Black' });

  it('stops when the Fortress leaves play', () => {
    const later = { ...hero, id: 'later', name: 'later', img: 'later' };
    const log = [move(hero), move(tower, 'discard', 'territory'), move(later)];
    const hits = preventsInBattle(log, [hero, later, { ...tower, zone: 'discard' }, jabin(at)], ME).hits;
    expect(hits.get('later')).toBeUndefined();
  });

  it('Tower of Thebez negates Heroes with a black Canaanite lying on it', () => {
    expect(fight([hero], [tower, jabin({ x: 0.51, y: 0.2 })]).get('hero')).toMatchObject({ result: 'stopped', by: 'tower' });
    expect(fight([hero], [tower, jabin({ x: 0.7, y: 0.1 })]).get('hero')).toBeUndefined();
    expect(fight([hero], [tower]).get('hero')).toBeUndefined();
  });

  it('but not while you have an Evil Character that is no Canaanite', () => {
    const other = card('naaman', 'Naaman', YOU, 'territory', { at: { x: 0.1, y: 0.1 } });
    expect(fight([hero], [tower, jabin(at), other]).get('hero')).toBeUndefined();
  });

  it('Chamber of Angels negates evil cards in territories with an angel on it', () => {
    const chamber = card('chamber', 'Chamber of Angels (GoC)', ME, 'territory', { at });
    const angel = card('angel', 'Michael (Ki)', ME, 'territory', { at });
    const witness = CARDS.find((c) => c.class?.includes('Territory') && c.type === 'Evil Character' && /^Negate characters in territories/i.test(c.specialAbility));
    const accusing = card('evil', witness?.name ?? 'Naaman', YOU, 'territory', witness ? {} : { cardClass: 'Territory', specialAbility: 'While you control a Hero, negate characters in territories.' });
    const see = (others: TableCard[]) => preventsInBattle([], others, undefined).standing.map((s) => s.card.id);
    expect(see([chamber, angel, accusing])).toContain('chamber');
    expect(see([chamber, accusing])).not.toContain('chamber');
  });
});
