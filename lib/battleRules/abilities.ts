/**
 * What each K and L ability does, as data. Keyed by the exact printed text, so
 * the twins in the two decks share an entry and a reworded card fails the test
 * instead of quietly keeping its old behaviour.
 */

import type { Align } from './cards';

export interface Filter {
  align?: Align;
  kind?: 'hero' | 'evilCharacter' | 'enhancement';
  book?: string;
  oldTestament?: true;
  brigade?: string;
  identifier?: string;
  generic?: true;
  warrior?: true;
  weapon?: true;
  female?: true;
  minStrength?: number;
  /** Only a band reads it: a card the other player owns. */
  opponents?: true;
}

export type Pile = 'deck' | 'reserve' | 'discard';
export type RemoveTo = 'discard' | 'underdeck' | 'topdeck' | 'hand' | 'shuffle' | 'territory';

export type Effect =
  /** Negate one card in play. With `discard`, that card is then discarded. */
  | { do: 'negate'; what: Filter; discard?: true }
  /** Remove one chosen card. `where` is 'play' (battle and territories) or 'territory'. */
  | { do: 'remove'; what: Filter; to: RemoveTo; where: 'play' | 'territory'; may?: true }
  /** Remove every matching card in battle, all at once. */
  | { do: 'removeAll'; what: Filter; to: RemoveTo }
  /** "Discard this card to discard a Hero." */
  | { do: 'discardSelfToDiscard'; what: Filter }
  /** "Discard the top card of a deck to withdraw a Hero in battle." */
  | { do: 'discardTopToWithdraw'; what: Filter }
  /** "Choose an Evil Character to block." It has to be in the opponent's territory (REG, Choose Opponent). */
  | { do: 'chooseBlocker' }
  /** "Withdraw all but one Hero in battle." The player using the card picks who stays (the site owner, 2026-12-28). */
  | { do: 'withdrawAllButOne'; what: Filter }
  /** "Negate band abilities." Those in battle when it is used, not ones played later. */
  | { do: 'negateBands' }
  | { do: 'withdrawSelf' }
  | { do: 'draw'; count: number }
  /** Move one of your cards out of a pile. */
  | { do: 'fetch'; what: Filter; from: Pile[]; to: 'hand' | 'topdeck' | 'underdeck' }
  | { do: 'takeFromTop'; look: number; what: Filter }
  | { do: 'opponentHand'; what: Filter; to: 'topdeck' | 'underdeck' }
  | { do: 'band'; what: Filter; upTo: number }
  | { do: 'exchangeSelf'; what: Filter; from: Pile[] }
  | { do: 'exchangeFromHand'; what: Filter }
  | { do: 'underdeckHandToDraw' }
  | { do: 'archer' }
  /** "Underdeck this card to underdeck a good card in a territory." */
  | { do: 'underdeckSelfToUnderdeck'; what: Filter }
  | { do: 'playSoul'; from: 'aDeck' | 'opponentDeck' }
  | { do: 'playEvilCharacter' }
  | { do: 'discardToAdd'; what: Filter }
  | { do: 'rescue' }
  | { do: 'look'; at: string }
  /** The player picks one. With `may`, "do nothing" is also offered. */
  | { do: 'choose'; may?: true; options: Effect[] };

export interface Ability {
  /** Happens when the card is played or enters battle, in order. */
  effects?: Effect[];
  /** What a Covenant or Curse does when it is activated as an Artifact. */
  asArtifact?: Effect[];
  /** "Protect this character from lone Heroes." On while the card is in battle and not negated. */
  protectFromLoneHeroes?: true;
  /** "While an evil weapon is in battle, protect this character from harm." */
  protectWithEvilWeapon?: true;
  /** Artifact: draw when an opponent uses a good or evil draw ability. */
  drawsOffOpponentDraw?: true;
  /** Fortress: draw when your lone Hero from this book attacks. */
  loneAttackDraw?: string;
  /** Lost Soul: draw if this soul is rescued. */
  drawIfRescued?: true;
}

const HERO: Filter = { kind: 'hero' };
const EVIL_CHARACTER: Filter = { kind: 'evilCharacter' };
const GOOD_ENH: Filter = { kind: 'enhancement', align: 'good' };
const EVIL_ENH: Filter = { kind: 'enhancement', align: 'evil' };
const GOOD: Filter = { align: 'good' };
const EVIL: Filter = { align: 'evil' };

const draw = (count: number): Effect => ({ do: 'draw', count });
const may = (...options: Effect[]): Effect => ({ do: 'choose', may: true, options });
const band = (what: Filter, upTo = 1): Effect => ({ do: 'band', what, upTo });
const fetch = (what: Filter, from: Pile[], to: 'hand' | 'topdeck' | 'underdeck'): Effect => ({ do: 'fetch', what, from, to });
const CURSE: Effect[] = [may({ do: 'underdeckSelfToUnderdeck', what: GOOD })];

const entries: [string, Ability][] = [
  // ─── Good Enhancements ───
  ['Negate a card.', { effects: [{ do: 'negate', what: {} }] }],
  ['Negate and discard an evil Enhancement. You may draw 1.', { effects: [{ do: 'negate', what: EVIL_ENH, discard: true }, may(draw(1))] }],
  ['Opponent must underdeck an evil card from hand. Bounce an Evil Character.', { effects: [
    { do: 'opponentHand', what: EVIL, to: 'underdeck' },
    { do: 'remove', what: EVIL_CHARACTER, to: 'hand', where: 'play' },
  ] }],
  ['Shuffle all Evil Characters in battle.', { effects: [{ do: 'removeAll', what: EVIL_CHARACTER, to: 'shuffle' }] }],
  ['Underdeck all Evil Characters in battle.', { effects: [{ do: 'removeAll', what: EVIL_CHARACTER, to: 'underdeck' }] }],
  ['You may play a Lost Soul and an Evil Character from an opponent’s deck.', { effects: [may({ do: 'playSoul', from: 'opponentDeck' }), may({ do: 'playEvilCharacter' })] }],
  ['Negate an evil Enhancement. Discard all evil Enhancements in battle.', { effects: [{ do: 'negate', what: EVIL_ENH }, { do: 'removeAll', what: EVIL_ENH, to: 'discard' }] }],
  ['Negate an evil card. Hero may band to an O.T. Hero.', { effects: [{ do: 'negate', what: EVIL }, may(band({ kind: 'hero', oldTestament: true }))] }],
  ['Discard an evil card.', { effects: [{ do: 'remove', what: EVIL, to: 'discard', where: 'play' }] }],
  ['Negate an evil card. Opponent must topdeck an evil card from hand.', { effects: [{ do: 'negate', what: EVIL }, { do: 'opponentHand', what: EVIL, to: 'topdeck' }] }],

  // ─── Evil Enhancements ───
  ['You may look at the top 6 cards of deck: Take up to 1 evil card and underdeck the rest.', { effects: [may({ do: 'takeFromTop', look: 6, what: EVIL })] }],
  ['Negate a good Enhancement. You may draw 2.', { effects: [{ do: 'negate', what: GOOD_ENH }, may(draw(2))] }],
  ['You may discard this card to discard a Hero.', { effects: [may({ do: 'discardSelfToDiscard', what: HERO })] }],
  ['You may topdeck an evil card from Reserve or underdeck a Hero.', { effects: [may(fetch(EVIL, ['reserve'], 'topdeck'), { do: 'remove', what: HERO, to: 'underdeck', where: 'play' })] }],
  ['Negate a good Enhancement or bounce a Hero.', { effects: [{ do: 'choose', options: [{ do: 'negate', what: GOOD_ENH }, { do: 'remove', what: HERO, to: 'hand', where: 'play' }] }] }],
  ['Negate a good Enhancement. Discard all good Enhancements in battle.', { effects: [{ do: 'negate', what: GOOD_ENH }, { do: 'removeAll', what: GOOD_ENH, to: 'discard' }] }],
  ['Discard all Heroes in battle.', { effects: [{ do: 'removeAll', what: HERO, to: 'discard' }] }],

  // ─── Covenants and Curses: as an Enhancement, or as an Artifact ───
  ['EE: Negate and discard a good card. / A: Underdeck this card to underdeck a good card in a territory.', { effects: [{ do: 'negate', what: GOOD, discard: true }], asArtifact: CURSE }],
  ['EE: Negate and discard a good Enhancement. / A: Underdeck this card to underdeck a good card in a territory.', { effects: [{ do: 'negate', what: GOOD_ENH, discard: true }], asArtifact: CURSE }],

  // ─── Evil Characters ───
  ['Negate a Hero. You may topdeck an evil card from Reserve.', { effects: [{ do: 'negate', what: HERO }, may(fetch(EVIL, ['reserve'], 'topdeck'))] }],
  ['You may underdeck a Hero in a territory. Hero’s owner may underdeck a good card from hand instead.', { effects: [may({ do: 'archer' })] }],
  ['You may take an evil weapon from Reserve or underdeck an evil weapon from discard pile.', { effects: [may(fetch({ align: 'evil', weapon: true }, ['reserve'], 'hand'), fetch({ align: 'evil', weapon: true }, ['discard'], 'underdeck'))] }],
  ['Protect this character from lone Heroes. You may look at a hand.', { protectFromLoneHeroes: true, effects: [may({ do: 'look', at: 'a hand' })] }],
  ['You may take an evil O.T. card from Reserve.', { effects: [may(fetch({ align: 'evil', oldTestament: true }, ['reserve'], 'hand'))] }],

  // ─── Heroes ───
  ['You may look at a hand or take a good O.T. card from Reserve.', { effects: [may({ do: 'look', at: 'a hand' }, fetch({ align: 'good', oldTestament: true }, ['reserve'], 'hand'))] }],
  ['You may play a Lost Soul from a deck or draw 1.', { effects: [may({ do: 'playSoul', from: 'aDeck' }, draw(1))] }],
  ['Negate an evil card. You may draw 1.', { effects: [{ do: 'negate', what: EVIL }, may(draw(1))] }],
  ['You may look at the top 3 cards of deck: Take up to 1 and underdeck the rest.', { effects: [may({ do: 'takeFromTop', look: 3, what: {} })] }],
  ['May band to a generic warrior, or you may draw 1.', { effects: [may(band({ kind: 'hero', generic: true, warrior: true }), draw(1))] }],
  ['May band to a generic prophet, or you may draw 2.', { effects: [may(band({ kind: 'hero', generic: true, identifier: 'Prophet' }), draw(2))] }],
  ['May band to a generic priest, or you may draw 2.', { effects: [may(band({ kind: 'hero', generic: true, identifier: 'Priest' }), draw(2))] }],
  ['May band to a generic Exodus female, or you may draw 1.', { effects: [may(band({ kind: 'hero', generic: true, book: 'Exodus', female: true }), draw(1))] }],
  ['May band to a purple I Samuel Hero, or you may draw 2.', { effects: [may(band({ kind: 'hero', brigade: 'Purple', book: 'I Samuel' }), draw(2))] }],
  ['May band to a white Exodus Hero, or you may draw 2.', { effects: [may(band({ kind: 'hero', brigade: 'White', book: 'Exodus' }), draw(2))] }],
  ['You may look at opponent’s hand. You may withdraw this Hero.', { effects: [may({ do: 'look', at: 'opponent’s hand' }), may({ do: 'withdrawSelf' })] }],
  ['You may take a good O.T. card from Reserve or draw 1.', { effects: [may(fetch({ align: 'good', oldTestament: true }, ['reserve'], 'hand'), draw(1))] }],

  // ─── Dominant, Artifacts, Lost Souls ───
  ['Negate and rescue a Lost Soul.', { effects: [{ do: 'rescue' }] }],
  ['If an opponent uses a good or evil draw ability, you may draw 1.', { drawsOffOpponentDraw: true }],
  ['If put in play, you may look at opponent’s hand or Reserve.', { effects: [may({ do: 'look', at: 'opponent’s hand' }, { do: 'look', at: 'opponent’s Reserve' })] }],
  ['If put in play, you may underdeck a card from hand to draw 1.', { effects: [may({ do: 'underdeckHandToDraw' })] }],
  ['If rescued, you may draw 1.', { drawIfRescued: true }],
];

// The texts that differ between the decks only by whose cards they name.
const PEOPLES: [adjective: string, article: string, dominant: string, evilBook: string, mass: string][] = [
  ['Egyptian', 'an', 'You may take an evil Egyptian from deck or Reserve. Discard a Hero in a territory to add an evil Egyptian to battle.', 'Exodus', 'Egyptian may band to up to 3 O.T. Egyptians.'],
  ['Philistine', 'a', 'You may take an evil Philistine from deck or Reserve. Discard a Hero in a territory to add an evil Philistine to battle.', 'I Samuel', 'Philistine may band to up to 3 Philistines.'],
];
for (const [people, a, dominant, book, mass] of PEOPLES) {
  const them: Filter = { kind: 'evilCharacter', identifier: people };
  entries.push(
    [`May band to ${a} ${people}, or you may draw 1.`, { effects: [may(band(them), draw(1))] }],
    [`May band to ${a} ${people} with strength 10 or greater, or you may draw 1.`, { effects: [may(band({ ...them, minStrength: 10 }), draw(1))] }],
    [mass, { effects: [may(band(them, 3))] }],
    [dominant, { effects: [may(fetch(them, ['deck', 'reserve'], 'hand')), { do: 'discardToAdd', what: them }] }],
    [`You may draw 2 or take an evil ${book} card from Reserve.`, { effects: [may(draw(2), fetch({ align: 'evil', book }, ['reserve'], 'hand'))] }],
    [`You may underdeck an evil ${book} Enhancement from discard pile.`, { effects: [may(fetch({ ...EVIL_ENH, book }, ['discard'], 'underdeck'))] }],
    [`If put in play, you may exchange a card from hand with an evil ${people} from deck.`, { effects: [may({ do: 'exchangeFromHand', what: them })] }],
  );
}

for (const [book, a] of [['I Samuel', 'a'], ['Exodus', 'an']]) {
  const heroes: Filter = { kind: 'hero', book };
  const enhancements: Filter = { ...GOOD_ENH, book };
  entries.push(
    [`GE: Negate and discard an evil card. / A: You may underdeck ${a} ${book} Hero from discard pile or Reserve.`, { effects: [{ do: 'negate', what: EVIL, discard: true }], asArtifact: [may(fetch(heroes, ['discard', 'reserve'], 'underdeck'))] }],
    [`O.T. human may band to up to 3 ${book} Heroes.`, { effects: [may(band(heroes, 3))] }],
    [`You may topdeck a good ${book} Enhancement from deck or Reserve.`, { effects: [may(fetch(enhancements, ['deck', 'reserve'], 'topdeck'))] }],
    [`You may take a good ${book} Enhancement from deck.`, { effects: [may(fetch(enhancements, ['deck'], 'hand'))] }],
    [`You may exchange this card with ${a} ${book} Hero from Reserve or discard pile.`, { effects: [may({ do: 'exchangeSelf', what: heroes, from: ['reserve', 'discard'] })] }],
    [`You may underdeck a good ${book} Enhancement from discard pile or Reserve.`, { effects: [may(fetch(enhancements, ['discard', 'reserve'], 'underdeck'))] }],
    [`If put in play, you may take ${a} ${book} Hero from deck or Reserve. If your lone ${book} Hero attacks, you may draw 1.`, { effects: [may(fetch(heroes, ['deck', 'reserve'], 'hand'))], loneAttackDraw: book }],
  );
}

const ABILITIES = new Map(entries);

const JUDGE: Filter = { kind: 'hero', identifier: 'Judge' };

/**
 * The Learn to Play cards. Added a lesson at a time: a card whose text is not
 * here is one the rules cannot play yet, and `knowsAbility` says so.
 */
const LESSON_ABILITIES: [string, Ability][] = [
  // Lesson 8, Picking your fight.
  ['May band to opponent’s hero.', { effects: [may(band({ kind: 'hero', opponents: true }))] }],
  ['Choose an Evil Character to block.', { effects: [{ do: 'chooseBlocker' }] }],
  ['Withdraw all gold Heroes in battle.', { effects: [{ do: 'removeAll', what: { kind: 'hero', brigade: 'Good Gold' }, to: 'territory' }] }],
  ['Discard the top card of a deck to withdraw a hero in battle.', { effects: [{ do: 'discardTopToWithdraw', what: HERO }] }],
  ['Topdeck all heroes in battle.', { effects: [{ do: 'removeAll', what: HERO, to: 'topdeck' }] }],
  ['While an evil weapon is in battle, protect this character from harm.', { protectWithEvilWeapon: true }],
  ['While an Evil Weapon is in battle, protect this character from harm.', { protectWithEvilWeapon: true }],
  // Lesson 10, Mass banding.
  ['Hero may band to up to 3 Judges.', { effects: [may(band(JUDGE, 3))] }],
  ['May band to an Egyptian.', { effects: [may(band({ kind: 'evilCharacter', identifier: 'Egyptian' }))] }],
  ['May band to a Philistine.', { effects: [may(band({ kind: 'evilCharacter', identifier: 'Philistine' }))] }],
  ['May band to a Judge.', { effects: [may(band(JUDGE))] }],
  // His star ability is for when he is drawn, never in battle.
  ['STAR: Draw 1.\nHERO: May band to a Judge.', { effects: [may(band(JUDGE))] }],
  ['Withdraw all but one hero in battle.', { effects: [{ do: 'withdrawAllButOne', what: HERO }] }],
  ['Negate band abilities.', { effects: [{ do: 'negateBands' }] }],
  ['Draw 2 cards.', { effects: [draw(2)] }],
];
for (const [text, ability] of LESSON_ABILITIES) ABILITIES.set(text, ability);

export const knowsAbility = (text: string): boolean => !text || ABILITIES.has(text);

/** Undefined for a card with no ability; throws on text these rules do not know. */
export function abilityOf(text: string): Ability | undefined {
  if (!text) return undefined;
  const ability = ABILITIES.get(text);
  if (!ability) throw new Error(`No rules for this ability yet: ${text}`);
  return ability;
}
