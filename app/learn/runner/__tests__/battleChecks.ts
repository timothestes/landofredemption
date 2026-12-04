// Test helper for a lesson's whole-script test: a table model that checks why
// every character leaves an open battle.
//
// A character may be moved out of a battle for one of two reasons. The
// numbers have it defeated and it is discarded (its side losing outright, or
// both sides defeated at once in a mutual destruction, where each character
// is discarded in turn); or a card's ability took it out, which the script
// has to say, by naming the card in the step's `leavesBattleByAbility`. A move
// to another zone and a card put under a deck (top or bottom) are the same
// thing here; under a deck is never a defeat, so it is always an ability.
// Anything else is refused, as the game server would
// refuse a call, and written down in `problems`: a scripted discard of a
// character that was not losing is a mistake in the numbers or the deck
// order, and that is what this catches. A test asserts `problems` is empty.
//
// The end of a battle (everything going home at once) does not come through
// here; that is the table's own doing, not a move. Nor do the cards a rewind
// puts back (a `rewind` step's repairs): the table goes back to how it was,
// and nothing is defeated.

import { battleSideOf, computeInitiative, type BattleCardLike, type BattleSeat } from '@/app/play/lib/battleMath';
import type { Lesson, Seat } from '../../lessons/types';
import { liesOn } from '../battleSlots';
import type { RunnerOutput } from '../lessonRunner';
import type { ModelCard, TableModel } from '../tableModel';

export interface BattleCheckOptions {
  /**
   * Evil Characters who are protected from lone heroes (Pharaoh, Hard
   * Hearted; the Herod who is protected). Against one of them a side with
   * exactly one Hero in battle has its total strength counted as zero, the
   * enhancements it has played included: the protected card cannot be
   * targeted by the lone Hero's strength or by an enhancement he uses. Once a
   * second Hero is in the battle, everything counts.
   */
  loneHeroProtected?: string[];
}

const isHeroType = (type: string) => type.toLowerCase().includes('hero');

/**
 * The battle as the table's own battle maths sees it. `lastPlay` only matters
 * when nobody is losing.
 */
export function initiative(model: TableModel, lastPlay: Seat | null = null, options: BattleCheckOptions = {}) {
  const likes: BattleCardLike[] = model.cards().filter((c) => c.zone === 'battle').map((c) => ({
    ownerSeat: String(c.ownerSeat) as BattleSeat,
    dbX: parseFloat(c.posX || '0'),
    cardRelW: model.snapshot().battleCardRelW,
    strength: c.def.strength,
    toughness: c.def.toughness,
    brigade: c.def.brigade,
    cardType: c.def.type,
    specialAbility: c.def.ability,
    isFlipped: false,
    cardName: c.def.name,
  }));
  const protectedNames = options.loneHeroProtected ?? [];
  if (protectedNames.length > 0) {
    const sideOf = (c: BattleCardLike) => battleSideOf(c);
    const against = (side: BattleSeat) => (side === '0' ? '1' : '0');
    for (const side of ['0', '1'] as const) {
      const heroes = likes.filter((c) => sideOf(c) === side && isHeroType(c.cardType)).length;
      const blocked = likes.some((c) => sideOf(c) === against(side) && protectedNames.includes(c.cardName));
      if (heroes === 1 && blocked) for (const c of likes) if (sideOf(c) === side) c.strength = '0';
    }
  }
  return computeInitiative(likes, String(model.battleAttackerSeat()) as BattleSeat, lastPlay === null ? '' : (String(lastPlay) as BattleSeat));
}

/** What `initiative` gives when `seat` is losing by the numbers. */
export const losing = (seat: Seat) => ({ kind: 'initiative', seat: String(seat), reason: 'losing' });

const isCharacter = (c: ModelCard) => c.def.type === 'Hero' || c.def.type === 'Evil Character';

/**
 * What is out of place in the battle zone, in words; empty when both sides
 * are laid out by the rule in battleSlots.ts. On each side the characters
 * stand at one height and no character covers any part of another, and every
 * other card lies on a character (a weapon attached to its warrior is tucked
 * in by the table, and is not looked at).
 */
export function battleLayoutProblems(model: TableModel): string[] {
  const width = model.snapshot().battleCardRelW;
  const problems: string[] = [];
  for (const seat of [0, 1] as const) {
    const side = model
      .cards()
      .filter((c) => c.zone === 'battle' && c.ownerSeat === seat && c.attachedTo === '')
      .map((c) => ({ name: c.def.name, x: parseFloat(c.posX), y: parseFloat(c.posY), character: isCharacter(c) }));
    const characters = side.filter((c) => c.character);
    for (const c of characters) {
      if (c.y !== characters[0].y) problems.push(`${c.name} is not level with ${characters[0].name}`);
      if (characters.some((o) => o !== c && Math.abs(o.x - c.x) < width)) problems.push(`${c.name} overlaps another character`);
    }
    // A beaten character is discarded before the battle closes, and what was played on it stays behind a moment.
    if (characters.length === 0) continue;
    for (const c of side.filter((s) => !s.character)) {
      if (!characters.some((host) => liesOn(c, host, width))) problems.push(`${c.name} does not lie on a character`);
    }
  }
  return problems;
}

/** Where the test learner sets a card down in a territory (playLesson.ts), as the table stores it. */
const SET_DOWN_BY_HAND = ['0.3', '0.4'];

/**
 * What in a seat's territory does not agree with the line "Most players keep
 * Heroes in a row along the top of their territory, and Evil Characters in a
 * row below", in words. `rows` is the height of each row in that seat's own
 * coordinates (the opponent's run the other way up the screen). No card may
 * be straight above another either: a phone's territory is one card tall, so
 * there the two rows are one line and the upper card would cover the lower.
 *
 * A card the learner has just set down themselves is left out, until the
 * script slides it into its row; so is a weapon attached to its warrior.
 */
export function territoryRowProblems(model: TableModel, seat: Seat, rows: { hero: number; evil: number }): string[] {
  const cards = model
    .cards()
    .filter((c) => c.zone === 'territory' && c.ownerSeat === seat && c.attachedTo === '')
    .filter((c) => !(c.posX === SET_DOWN_BY_HAND[0] && c.posY === SET_DOWN_BY_HAND[1]));
  const problems: string[] = [];
  for (const c of cards) {
    const y = parseFloat(c.posY);
    if (c.def.type === 'Hero' && y !== rows.hero) problems.push(`${c.def.name} is not in the Heroes' row`);
    if (c.def.type === 'Evil Character' && y !== rows.evil) problems.push(`${c.def.name} is not in the Evil Characters' row`);
    const over = cards.find((o) => o !== c && Math.abs(parseFloat(o.posX) - parseFloat(c.posX)) < 0.08);
    if (over) problems.push(`${c.def.name} is in line with ${over.def.name}`);
  }
  return problems;
}

export interface BattleChecks {
  /** Play the lesson on this, in place of the model it wraps. */
  model: TableModel;
  /** Pass every answer of the runner's here (playLesson's `onOutput`), so the checks know which step is on. */
  see: (out: RunnerOutput) => void;
  /** The battle as the table's maths sees it, with this check's lone-hero protection (see `initiative`). */
  initiative: (lastPlay?: Seat | null) => ReturnType<typeof initiative>;
  /** Characters discarded out of a battle with the numbers against them, in order. */
  defeated: string[];
  /** Characters a declared ability took out of a battle, in order. */
  byAbility: string[];
  /**
   * Every move the check refused, in words. Assert it is empty: a refused
   * move the script made stops the lesson instead of throwing (the driver
   * turns a refused call into a stopped lesson), so the reason is only here.
   */
  problems: string[];
}

export function withBattleChecks(lesson: Lesson, model: TableModel, options: BattleCheckOptions = {}): BattleChecks {
  const defeated: string[] = [];
  const byAbility: string[] = [];
  const problems: string[] = [];
  /** Characters that were in a mutual destruction when its first one was discarded. */
  const doomed = new Set<string>();
  let stepId: string | null = null;
  const state = (lastPlay: Seat | null = null) => initiative(model, lastPlay, options);

  /**
   * The one rule for every way a character can leave an open battle: a move
   * to another zone, or under a deck. Throws, and writes the reason in
   * `problems`, when the character has no right to go.
   */
  function checkLeaving(cardId: string, toZone: string) {
    const card = model.cards().find((c) => c.id === cardId);
    const step = lesson.steps.find((s) => s.id === stepId);
    if (!card || step?.kind === 'rewind' || card.zone !== 'battle' || toZone === 'battle' || !isCharacter(card)) return;
    const declared = (step?.leavesBattleByAbility ?? []).some(
      (ref) => ref.seat === card.homeSeat && ref.name === card.def.name,
    );
    if (declared) {
      byAbility.push(card.def.name);
      return;
    }
    let beaten = false;
    if (toZone === 'discard' && doomed.delete(card.id)) {
      beaten = true;
    } else if (toZone === 'discard') {
      const now = state(card.ownerSeat);
      if (now.kind === 'initiative' && now.reason === 'mutual-destruction') {
        // Both sides are defeated at once. The others follow this one out.
        for (const c of model.cards()) if (c.zone === 'battle' && isCharacter(c) && c !== card) doomed.add(c.id);
        beaten = true;
      } else {
        // No tie, no stalemate: the side losing by the numbers is this card's.
        beaten = JSON.stringify(state()) === JSON.stringify(losing(card.ownerSeat));
      }
    }
    if (!beaten) {
      const problem =
        toZone === 'discard'
          ? `${stepId}: ${card.def.name} was discarded from battle, but the numbers do not have it losing ` +
            `(${JSON.stringify(state())}) and the step does not name it in leavesBattleByAbility`
          : `${stepId}: ${card.def.name} left the battle for ${toZone}, and the step does not name it in leavesBattleByAbility`;
      problems.push(problem);
      throw new Error(problem);
    }
    defeated.push(card.def.name);
  }

  const checked: TableModel = {
    ...model,
    async moveCard(cardId, toZone, posX, posY, toSeat) {
      checkLeaving(cardId, toZone);
      return model.moveCard(cardId, toZone, posX, posY, toSeat);
    },
    // Under a deck is no defeat: a character goes there only by a card's ability.
    async moveCardToBottomOfDeck(cardId) {
      checkLeaving(cardId, 'deck');
      return model.moveCardToBottomOfDeck(cardId);
    },
    async moveCardToTopOfDeck(cardId) {
      checkLeaving(cardId, 'deck');
      return model.moveCardToTopOfDeck(cardId);
    },
  };
  return { model: checked, see: (out) => { stepId = out.stepId; }, initiative: state, defeated, byAbility, problems };
}
