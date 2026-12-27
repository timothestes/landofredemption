import { describe, it, expect } from 'vitest';
import { couldHaveCaused, onlyThisCard } from '../couldHaveCaused';

const ME = 1n;
const OPP = 2n;
const row = (id: number, cardName: string, cardType: string, specialAbility: string, ownerId = ME) => ({ id: BigInt(id), cardName, cardType, specialAbility, ownerId });

const SHUFFLER = row(1, 'Shuffler', 'GE', 'Shuffle an Evil Character in play.');
const VICTORY = row(2, "David's Victory [K]", 'GE', 'Underdeck all Evil Characters in battle.');
const CHRONICLES = row(3, 'Chronicles of the Kings (LoC)', 'Dominant', 'LAMB: Negate and discard all Curses, idols and evil Enhancements. REAPER: Negate and discard all Covenants, Temple Artifacts and good Enhancements.', OPP);
const GOLIATH = row(4, 'Goliath', 'Evil Character', '', OPP);
const SWORD = row(5, 'Sword', 'GE', 'You may draw 1.');
const BANDER = row(6, 'Bander', 'Hero', 'May band to a Hero.');
const HERO = row(7, 'Hero', 'Hero', 'You may take a card from Reserve.');
const PLAYER = row(8, 'Jacob', 'Hero', 'You may play a Genesis Enhancement.');
const CARDS = [SHUFFLER, VICTORY, CHRONICLES, GOLIATH, SWORD, BANDER, HERO, PLAYER];

type Card = (typeof CARDS)[number];
let id = 1n;
const act = (actionType: string, card: Card | null, payload: object = {}, playerId = ME) =>
  ({ id: id++, actionType, playerId, payload: JSON.stringify({ ...(card && { cardInstanceId: card.id.toString(), cardName: card.cardName }), ...payload }) });
const play = (card: Card, to: string, by = ME) => act('MOVE_CARD', card, { from: 'hand', to }, by);
const could = (card: Card, action: ReturnType<typeof act>) => couldHaveCaused(card, action, CARDS);

describe('what a negated card could have done', () => {
  it('shows only the shuffle for a card that shuffles an Evil Character', () => {
    expect(could(SHUFFLER, act('SHUFFLE_INTO_DECK', GOLIATH))).toBe(true);
    expect(could(SHUFFLER, act('SHUFFLE_INTO_DECK', SWORD))).toBe(false);
    expect(could(SHUFFLER, act('MOVE_CARD', GOLIATH, { from: 'battle', to: 'discard' }))).toBe(false);
    expect(could(SHUFFLER, act('MOVE_TO_BOTTOM_OF_DECK', GOLIATH))).toBe(false);
    expect(could(SHUFFLER, act('DRAW', null))).toBe(false);
  });

  it('leaves out the next card played, above all the Dominant doing the negating', () => {
    expect(could(VICTORY, play(CHRONICLES, 'territory', OPP))).toBe(false);
    expect(could(VICTORY, play(SWORD, 'battle'))).toBe(false);
    expect(could(PLAYER, play(CHRONICLES, 'territory'))).toBe(false);
    expect(could(VICTORY, act('MOVE_TO_BOTTOM_OF_DECK', GOLIATH))).toBe(true);
  });

  it('keeps cards that a band or "play a card" ability brought in', () => {
    expect(could(BANDER, act('ENTER_BATTLE', HERO))).toBe(true);
    expect(could(BANDER, play(SWORD, 'battle'))).toBe(false);
    expect(could(BANDER, act('ENTER_BATTLE', GOLIATH, {}, OPP))).toBe(false);
    expect(could(PLAYER, play(SWORD, 'battle'))).toBe(true);
  });

  it('shows a take from the other Territory, and a rescue', () => {
    const LEADING = row(10, 'Leading Others Astray (EC)', 'EE', 'Convert a human Hero to a crimson heretic and take it to your territory. That heretic gains the ability, Protect a N.T. Lost Soul from rescue.');
    const RESCUER = row(11, 'Rescuer', 'Dominant', 'Rescue a Lost Soul.');
    const SOUL = row(12, 'Lost Soul', 'LS', '', OPP);
    const take = act('MOVE_CARD', HERO, { from: 'territory', to: 'territory' });
    expect(could(LEADING, take)).toBe(true);
    expect(could(SHUFFLER, take)).toBe(false);
    expect(could(BANDER, take)).toBe(false);
    expect(could(LEADING, act('MEEK', HERO))).toBe(false);
    expect(could(RESCUER, act('RESCUE_LOST_SOUL', SOUL))).toBe(true);
    expect(could(SHUFFLER, act('RESCUE_LOST_SOUL', SOUL))).toBe(false);
  });

  it('believes the log when a right-click ability names its card', () => {
    expect(could(SWORD, act('DISCARD_TOP_OF_DECK', null, { sourceCardName: 'Sword' }))).toBe(true);
    expect(could(SWORD, act('DISCARD_TOP_OF_DECK', null, { sourceCardName: 'Other' }))).toBe(false);
  });

  it('shows everything for a card whose text cannot be read', () => {
    expect(could(row(9, '', '', ''), act('DRAW', null))).toBe(true);
  });
});

describe('what starts ticked', () => {
  it('does not let a card that was already negated share the blame', () => {
    const twin = { ...row(13, 'Shuffler', 'GE', SHUFFLER.specialAbility), notes: 'Negated' };
    const log = [act('ENTER_BATTLE', SHUFFLER), act('ENTER_BATTLE', twin), act('SHUFFLE_INTO_DECK', GOLIATH)];
    const ticked = (other: object) => onlyThisCard(SHUFFLER, log.slice(2), log, [...CARDS, { ...twin, ...other }], true).size;
    expect(ticked({})).toBe(1);
    expect(ticked({ notes: '' })).toBe(0);
  });

  it('ticks what no other card played this phase could have done', () => {
    const enter = act('ENTER_BATTLE', HERO);
    const shuffle = play(SHUFFLER, 'battle');
    const gone = act('SHUFFLE_INTO_DECK', GOLIATH);
    const twin = row(10, 'Twin', 'GE', 'Shuffle a character.');
    expect(onlyThisCard(SHUFFLER, [gone], [enter, shuffle, gone], CARDS, true)).toEqual(new Set([gone.id.toString()]));
    const played = act('MOVE_CARD', twin, { from: 'hand', to: 'battle' });
    const later = act('SHUFFLE_INTO_DECK', GOLIATH);
    expect(onlyThisCard(SHUFFLER, [later], [enter, shuffle, played, later], [...CARDS, twin], true)).toEqual(new Set());
  });

  it('does not tick a card played from hand', () => {
    const enter = act('ENTER_BATTLE', PLAYER);
    const sword = play(SWORD, 'battle');
    expect(onlyThisCard(PLAYER, [sword], [enter, sword], CARDS, true)).toEqual(new Set());
  });
});
