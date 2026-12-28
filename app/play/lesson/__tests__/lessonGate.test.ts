import { describe, expect, it, vi } from 'vitest';
import {
  LESSON_GATE_CLOSED,
  gateActions,
  gateAllowsMove,
  gateAllowsPickup,
  gateAskedCards,
  gateHidesBattleButtons,
  gateMenuItems,
  gateAllowsSoul,
  judgeGatedCall,
  type GateTableView,
  type LessonDenied,
  type LessonGate,
} from '../lessonGate';
import { gateViewOf } from '../useGatedGameState';
import { readLessonTable } from '../lessonTable';
import { getLesson, getLessonSetup } from '../lessonHost';
import { firstBattleGameSetup } from '@/app/learn/lessons/firstBattle/lesson';
import { LESSONS } from '@/app/learn/lessons/registry';
import { learnerHasReserve } from '@/app/learn/runner/seatCards';

// Seat 0 is the learner (player id 10), seat 1 the scripted seat (id 20).
const cards: Record<string, { zone: string; ownerSeat: 0 | 1 }> = {
  '1': { zone: 'hand', ownerSeat: 0 },        // Othniel
  '2': { zone: 'territory', ownerSeat: 0 },   // a Hero already down
  '3': { zone: 'land-of-bondage', ownerSeat: 1 }, // the far seat's Lost Soul
  '4': { zone: 'battle', ownerSeat: 0 },
};
const view = (over: Partial<GateTableView> = {}): GateTableView => ({
  findCard: (id) => cards[id],
  seatOfPlayer: (id) => (id === '10' ? 0 : id === '20' ? 1 : undefined),
  mySeat: 0,
  battleAttackerSeat: '',
  ...over,
});
const gate = (over: Partial<LessonGate> = {}): LessonGate => ({ moves: [], controls: [], ...over });
const denied = (v: ReturnType<typeof judgeGatedCall>) => (v.allowed === false ? v.denied : 'ALLOWED');

describe('the battle buttons', () => {
  it('show all through a battle, unless the lesson or the rules say otherwise', () => {
    expect(gateHidesBattleButtons(null)).toBe(false);
    expect(gateHidesBattleButtons(gate())).toBe(false);
    expect(gateHidesBattleButtons(gate({ rulesEndBattles: true, controls: ['end-battle'] }))).toBe(true);
  });
  it('show only on a step that asks for one, when the lesson wants that', () => {
    expect(gateHidesBattleButtons(gate({ battleButtonsWhenAsked: true }))).toBe(true);
    expect(gateHidesBattleButtons(gate({ battleButtonsWhenAsked: true, controls: ['end-turn'] }))).toBe(true);
    for (const c of ['win-battle', 'battle-lost', 'end-battle']) {
      expect(gateHidesBattleButtons(gate({ battleButtonsWhenAsked: true, controls: [c] })), c).toBe(false);
    }
  });
});

describe('the closed gate', () => {
  it('refuses every action the table has', () => {
    const names = [
      'moveCard', 'moveCardsBatch', 'enterBattle', 'updateCardPosition', 'attachCard', 'detachCard',
      'drawCard', 'drawMultiple', 'shuffleDeck', 'rollDice', 'setPhase', 'endTurn', 'resolveBattle',
      'endBattle', 'surrenderSoul', 'rescueLostSoul', 'meekCard', 'flipCard', 'addCounter', 'setNote',
      'spawnLostSoul', 'executeCardAbility', 'reloadDeck', 'resignGame', 'sendChat', 'swapSeat',
      'reorderHand', 'moveCardToTopOfDeck', 'someReducerAddedNextYear',
    ];
    for (const name of names) {
      const verdict = judgeGatedCall(LESSON_GATE_CLOSED, name, ['1', 'territory', '', '', '', '10'], view());
      expect(verdict.allowed, name).toBe(false);
    }
  });
});

describe('the cards asked for, which the table draws over the others', () => {
  it('are those to move and those to open the menu of', () => {
    const asked = gateAskedCards(gate({
      moves: [{ cardId: '1', to: [{ zone: 'territory', seat: 0 }] }],
      menus: [{ cardId: '2', items: ['flip'] }],
    }));
    expect([...asked]).toEqual(['1', '2']);
  });

  it('do not count the Reserve search, which is open at every step', () => {
    expect(gateAskedCards(gate({ menus: [{ cardId: '2', items: ['search-reserve'] }] })).size).toBe(0);
    expect([...gateAskedCards(gate({ menus: [{ cardId: '2', items: ['search-reserve', 'flip'] }] }))]).toEqual(['2']);
  });
});

describe('moves', () => {
  const othnielToTerritory = gate({ moves: [{ cardId: '1', to: [{ zone: 'territory', seat: 0 }] }] });

  it('lets the named card go to the named zone of the named seat', () => {
    expect(judgeGatedCall(othnielToTerritory, 'moveCard', [1n, 'territory', '', '0.2', '0.5', '10'], view()).allowed).toBe(true);
    // An empty targetOwnerId leaves the card with its owner (seat 0).
    expect(judgeGatedCall(othnielToTerritory, 'moveCard', [1n, 'territory', '', '', '', ''], view()).allowed).toBe(true);
  });

  it('refuses the same card to any other zone or seat, as a drop', () => {
    expect(denied(judgeGatedCall(othnielToTerritory, 'moveCard', [1n, 'discard', '', '', '', '10'], view())))
      .toEqual({ kind: 'drop', cardId: '1', zone: 'discard', seat: 0 });
    expect(denied(judgeGatedCall(othnielToTerritory, 'moveCard', [1n, 'territory', '', '', '', '20'], view())))
      .toEqual({ kind: 'drop', cardId: '1', zone: 'territory', seat: 1 });
    // The Paragon shared owner is nobody's seat.
    expect(judgeGatedCall(othnielToTerritory, 'moveCard', [1n, 'territory', '', '', '', '0'], view()).allowed).toBe(false);
  });

  it('refuses any other card, as a card', () => {
    expect(denied(judgeGatedCall(othnielToTerritory, 'moveCard', [2n, 'territory', '', '', '', '10'], view())))
      .toEqual({ kind: 'card', cardId: '2' });
  });

  it('is per card: each card has its own destinations', () => {
    const two = gate({
      moves: [
        { cardId: '1', to: [{ zone: 'territory', seat: 0 }] },
        { cardId: '4', to: [{ zone: 'discard', seat: 0 }] },
      ],
    });
    expect(gateAllowsMove(two, '1', 'territory', 0)).toBe(true);
    expect(gateAllowsMove(two, '1', 'discard', 0)).toBe(false);
    expect(gateAllowsMove(two, '4', 'discard', 0)).toBe(true);
    expect(gateAllowsMove(two, '4', 'territory', 0)).toBe(false);
  });

  it("lets the learner take the far seat's card to the learner's own zone", () => {
    const takeSoul = gate({ moves: [{ cardId: '3', to: [{ zone: 'land-of-redemption', seat: 0 }] }] });
    expect(gateAllowsPickup(takeSoul, '3')).toBe(true);
    expect(judgeGatedCall(takeSoul, 'moveCard', [3n, 'land-of-redemption', '', '', '', '10'], view()).allowed).toBe(true);
    // Left with its owner it would land in the far seat's Land of Redemption.
    expect(judgeGatedCall(takeSoul, 'moveCard', [3n, 'land-of-redemption', '', '', '', ''], view()).allowed).toBe(false);
  });

  it('treats the battle zone as one shared band, whichever seat is named', () => {
    const attack = gate({ moves: [{ cardId: '2', to: [{ zone: 'battle', seat: 1 }] }] });
    expect(judgeGatedCall(attack, 'moveCard', [2n, 'battle', '', '0.6', '0.5', ''], view()).allowed).toBe(true);
    expect(judgeGatedCall(attack, 'enterBattle', [2n, '0.6', '0.5'], view()).allowed).toBe(true);
    expect(judgeGatedCall(attack, 'enterBattle', [1n, '0.6', '0.5'], view()).allowed).toBe(false);
  });

  it('judges a batch by its strictest card', () => {
    const g = gate({ moves: [{ cardId: '1', to: [{ zone: 'territory', seat: 0 }] }] });
    expect(judgeGatedCall(g, 'moveCardsBatch', ['["1"]', 'territory', '{}', '10', ''], view()).allowed).toBe(true);
    expect(judgeGatedCall(g, 'moveCardsBatch', ['["1","2"]', 'territory', '{}', '10', ''], view()).allowed).toBe(false);
    expect(judgeGatedCall(g, 'moveCardsBatch', ['not json', 'territory', '{}', '10', ''], view()).allowed).toBe(false);
    expect(judgeGatedCall(g, 'moveCardsBatch', ['[]', 'territory', '{}', '10', ''], view()).allowed).toBe(false);
  });

  it('refuses a nudge or a reorder in a zone the gate does not name, without a word', () => {
    const g = gate({ moves: [{ cardId: '1', to: [{ zone: 'territory', seat: 0 }] }] });
    expect(denied(judgeGatedCall(g, 'updateCardPosition', [1n, '0.1', '0.1'], view()))).toBeNull();
    expect(denied(judgeGatedCall(g, 'reorderHand', ['["1"]'], view()))).toBeNull();
    // Card 2 is in territory; a gate that sends it to territory lets it be nudged there.
    const nudge = gate({ moves: [{ cardId: '2', to: [{ zone: 'territory', seat: 0 }] }] });
    expect(judgeGatedCall(nudge, 'updateCardPosition', [2n, '0.1', '0.1'], view()).allowed).toBe(true);
  });

  it('sends a card to the deck only when the deck is a destination', () => {
    const g = gate({ moves: [{ cardId: '1', to: [{ zone: 'deck', seat: 0 }] }] });
    expect(judgeGatedCall(g, 'moveCardToTopOfDeck', [1n], view()).allowed).toBe(true);
    expect(judgeGatedCall(g, 'shuffleCardIntoDeck', [2n], view()).allowed).toBe(false);
  });
});

describe("the learner's own Reserve", () => {
  // Card 5 is in the learner's Reserve, card 6 too; card 1 is in hand, card 4 in battle.
  const reserveView = view({
    findCard: (id) => ({ '5': { zone: 'reserve', ownerSeat: 0 as const }, '6': { zone: 'reserve', ownerSeat: 0 as const } }[id as '5' | '6'] ?? cards[id]),
  });
  const takeFive = gate({ moves: [{ cardId: '5', to: [{ zone: 'hand', seat: 0 }] }] });

  it('a Reserve card the step allows may go to hand', () => {
    expect(judgeGatedCall(takeFive, 'moveCard', [5n, 'hand', '', '', '', '10'], reserveView).allowed).toBe(true);
    // The Reserve window's own call leaves the owner empty.
    expect(judgeGatedCall(takeFive, 'moveCard', [5n, 'hand', '', '', '', ''], reserveView).allowed).toBe(true);
    expect(judgeGatedCall(takeFive, 'moveCardsBatch', ['["5"]', 'hand', '', '10', ''], reserveView).allowed).toBe(true);
  });

  it('any other Reserve card is refused as that card', () => {
    expect(denied(judgeGatedCall(takeFive, 'moveCard', [6n, 'hand', '', '', '', '10'], reserveView)))
      .toEqual({ kind: 'card', cardId: '6' });
    expect(denied(judgeGatedCall(takeFive, 'moveCardsBatch', ['["5","6"]', 'hand', '', '10', ''], reserveView)))
      .toEqual({ kind: 'card', cardId: '6' });
    // The allowed card, taken anywhere but hand, is a drop.
    expect(denied(judgeGatedCall(takeFive, 'moveCard', [5n, 'discard', '', '', '', '10'], reserveView)))
      .toEqual({ kind: 'drop', cardId: '5', zone: 'discard', seat: 0 });
  });

  it('takes one card out of the Reserve at a time, even when the step allows either of two', () => {
    const eitherOne = gate({
      moves: [
        { cardId: '5', to: [{ zone: 'hand', seat: 0 }] },
        { cardId: '6', to: [{ zone: 'hand', seat: 0 }] },
      ],
    });
    // Each on its own, and a batch of one, goes.
    expect(judgeGatedCall(eitherOne, 'moveCard', [6n, 'hand', '', '', '', ''], reserveView).allowed).toBe(true);
    expect(judgeGatedCall(eitherOne, 'moveCardsBatch', ['["6"]', 'hand'], reserveView).allowed).toBe(true);
    // Both in one batch (the window's Move 2 cards to..., or a group drag) is
    // refused as the second, so that card's own refusal answers.
    expect(denied(judgeGatedCall(eitherOne, 'moveCardsBatch', ['["5","6"]', 'hand'], reserveView)))
      .toEqual({ kind: 'card', cardId: '6' });
    expect(denied(judgeGatedCall(eitherOne, 'moveCardsBatch', ['["6","5"]', 'hand', '', '10', ''], reserveView)))
      .toEqual({ kind: 'card', cardId: '5' });
  });

  it('a card may be put in the Reserve when the step allows it', () => {
    const putAway = gate({ moves: [{ cardId: '4', to: [{ zone: 'reserve', seat: 0 }] }] });
    expect(judgeGatedCall(putAway, 'moveCard', [4n, 'reserve', '', '0', '0', '10'], reserveView).allowed).toBe(true);
    expect(denied(judgeGatedCall(putAway, 'moveCard', [4n, 'reserve', '', '0', '0', '20'], reserveView)))
      .toEqual({ kind: 'drop', cardId: '4', zone: 'reserve', seat: 1 });
    expect(denied(judgeGatedCall(putAway, 'moveCard', [2n, 'reserve', '', '0', '0', '10'], reserveView)))
      .toEqual({ kind: 'card', cardId: '2' });
  });
});

describe('which lessons open the learner\'s own Reserve window', () => {
  const first = LESSONS[0].lesson;
  const reserveCard = first.seats[0].deck[0];

  it('is read from the lesson data: only a lesson that deals the learner a Reserve', () => {
    for (const { lesson } of LESSONS) {
      // Every written lesson without a learner Reserve keeps the window refused.
      if (!lesson.seats[lesson.learnerSeat].reserve?.length) expect(learnerHasReserve(lesson), lesson.id).toBe(false);
    }
    expect(learnerHasReserve(first)).toBe(false);
    const withReserve = { ...first, seats: [{ ...first.seats[0], reserve: [reserveCard] }, first.seats[1]] as typeof first.seats };
    expect(learnerHasReserve(withReserve)).toBe(true);
  });

  it('does not count an empty Reserve, or one dealt to the far seat only', () => {
    const empty = { ...first, seats: [{ ...first.seats[0], reserve: [] }, first.seats[1]] as typeof first.seats };
    expect(learnerHasReserve(empty)).toBe(false);
    const farOnly = { ...first, seats: [first.seats[0], { ...first.seats[1], reserve: [reserveCard] }] as typeof first.seats };
    expect(learnerHasReserve(farOnly)).toBe(false);
  });
});

describe('card menus and notes', () => {
  // The runner's gate for a "Bottom of Deck" step on card 2 and a "Negated" step on card 3.
  const menuGate = gate({
    moves: [{ cardId: '2', to: [{ zone: 'deck', seat: 0 }] }],
    menus: [
      { cardId: '2', items: ['bottom-of-deck'] },
      { cardId: '3', items: ['negated'] },
    ],
    notes: [{ cardId: '3', text: 'Negated' }],
  });

  it('names the items that work in each card menu, and none for any other card', () => {
    expect(gateMenuItems(menuGate, '2')).toEqual(['bottom-of-deck']);
    expect(gateMenuItems(menuGate, '3')).toEqual(['negated']);
    expect(gateMenuItems(menuGate, '1')).toEqual([]);
    // A gate with no menus at all (an older one, or the debug panel's).
    expect(gateMenuItems(gate(), '2')).toEqual([]);
  });

  it('lets the listed note be written on its card, however it is typed', () => {
    for (const text of ['Negated', 'negated', '  NEGATED ']) {
      expect(judgeGatedCall(menuGate, 'setNote', [3n, text], view()).allowed, text).toBe(true);
    }
  });

  it('refuses any other note, a note on another card, and clearing one, as a menu', () => {
    expect(denied(judgeGatedCall(menuGate, 'setNote', [3n, 'Prevented'], view())))
      .toEqual({ kind: 'menu', cardId: '3', detail: 'note' });
    expect(denied(judgeGatedCall(menuGate, 'setNote', [2n, 'Negated'], view())))
      .toEqual({ kind: 'menu', cardId: '2', detail: 'note' });
    expect(denied(judgeGatedCall(menuGate, 'setNote', [3n, ''], view())))
      .toEqual({ kind: 'menu', cardId: '3', detail: 'note' });
    expect(judgeGatedCall(gate(), 'setNote', [3n, 'Negated'], view()).allowed).toBe(false);
  });

  // The card is not in `moves`, so it cannot be dragged to the deck, where
  // the drop would offer the top as well: "Bottom of Deck" is the only way.
  it('sends a card to the bottom of its deck by the menu item alone, and never to the top or shuffled in', () => {
    const menuOnly = gate({ menus: [{ cardId: '2', items: ['bottom-of-deck'] }] });
    expect(judgeGatedCall(menuOnly, 'moveCardToBottomOfDeck', [2n], view()).allowed).toBe(true);
    expect(judgeGatedCall(menuOnly, 'moveCardToTopOfDeck', [2n], view()).allowed).toBe(false);
    expect(judgeGatedCall(menuOnly, 'shuffleCardIntoDeck', [2n], view()).allowed).toBe(false);
    expect(judgeGatedCall(menuOnly, 'moveCard', ['2', 'deck', '', '', '', ''], view()).allowed).toBe(false);
    // A menu that offers only "Negated" moves nothing.
    expect(denied(judgeGatedCall(menuGate, 'moveCardToBottomOfDeck', [3n], view())))
      .toEqual({ kind: 'card', cardId: '3' });
  });

  it('sends a card to the top of its deck by its own menu item alone', () => {
    const menuOnly = gate({ menus: [{ cardId: '2', items: ['top-of-deck'] }] });
    expect(judgeGatedCall(menuOnly, 'moveCardToTopOfDeck', [2n], view()).allowed).toBe(true);
    expect(judgeGatedCall(menuOnly, 'moveCardToBottomOfDeck', [2n], view()).allowed).toBe(false);
    expect(judgeGatedCall(menuOnly, 'shuffleCardIntoDeck', [2n], view()).allowed).toBe(false);
  });

  // Cruel Taskmaster's "Discard top 2 cards of opponent's deck": card 4 is
  // he, in battle; 5 and 6 the top of the far seat's deck.
  it("lets a card's own ability ask the far seat, and sends only the cards it names", () => {
    const deckCards: Record<string, { zone: string; ownerSeat: 0 | 1 }> = {
      ...cards,
      '5': { zone: 'deck', ownerSeat: 1 },
      '6': { zone: 'deck', ownerSeat: 1 },
      '7': { zone: 'deck', ownerSeat: 1 },
    };
    const v = view({ findCard: (id) => deckCards[id] });
    const abilityGate = gate({
      moves: [
        { cardId: '5', to: [{ zone: 'discard', seat: 1 }] },
        { cardId: '6', to: [{ zone: 'discard', seat: 1 }] },
      ],
      menus: [{ cardId: '4', items: ['ability'] }],
    });
    expect(gateMenuItems(abilityGate, '4')).toEqual(['ability']);
    expect(judgeGatedCall(abilityGate, 'requestOpponentAction', ['discard_deck_top', '{"count":2}'], v).allowed).toBe(true);
    expect(judgeGatedCall(abilityGate, 'completeZoneSearch', [9n], v).allowed).toBe(true);
    expect(judgeGatedCall(abilityGate, 'completeZoneSearch', [9n, false], v).allowed).toBe(true);
    // Only the discard the item sends: no other request, and no shuffle of
    // their deck when the request is closed.
    for (const other of ['shuffle_deck', 'draw_deck_top', 'discard_deck_bottom', 'look_deck_top', 'reveal_deck_top']) {
      expect(denied(judgeGatedCall(abilityGate, 'requestOpponentAction', [other, '{"count":2}'], v)), other)
        .toEqual({ kind: 'action', detail: 'requestOpponentAction' });
    }
    expect(denied(judgeGatedCall(abilityGate, 'completeZoneSearch', [9n, true], v)))
      .toEqual({ kind: 'action', detail: 'completeZoneSearch' });
    // The moves the approved request sends: to the far seat's own pile.
    expect(judgeGatedCall(abilityGate, 'moveCardsBatch', ['["5","6"]', 'discard', undefined, '20', 'top-of-deck'], v).allowed).toBe(true);
    expect(judgeGatedCall(abilityGate, 'moveCardsBatch', ['["5","6","7"]', 'discard', undefined, '20', 'top-of-deck'], v).allowed).toBe(false);
    expect(judgeGatedCall(abilityGate, 'moveCardsBatch', ['["5","6"]', 'discard', undefined, '10', 'top-of-deck'], v).allowed).toBe(false);
    // No ability in any menu: no request, as before.
    expect(denied(judgeGatedCall(menuGate, 'requestOpponentAction', ['discard_deck_top', '{"count":2}'], v)))
      .toEqual({ kind: 'action', detail: 'requestOpponentAction' });
    expect(judgeGatedCall(gate(), 'completeZoneSearch', [9n], v).allowed).toBe(false);
  });
});

describe('controls', () => {
  it('maps each control to its reducers', () => {
    const all = gate({
      controls: ['end-turn', 'phase-bar', 'end-battle', 'soul-chooser', 'draw', 'shuffle', 'roll'],
    });
    for (const name of ['endTurn', 'setPhase', 'endBattle', 'surrenderSoul', 'surrenderLostSoul', 'rescueLostSoul', 'drawCard', 'drawMultiple', 'shuffleDeck', 'rollDice']) {
      expect(judgeGatedCall(all, name, [], view()).allowed, name).toBe(true);
    }
    expect(denied(judgeGatedCall(gate(), 'endTurn', [], view()))).toEqual({ kind: 'control', control: 'end-turn' });
  });

  it('tells Win Battle from Battle Lost by who is attacking', () => {
    const win = gate({ controls: ['win-battle'] });
    const lost = gate({ controls: ['battle-lost'] });
    const attacking = view({ battleAttackerSeat: '0' });
    const defending = view({ battleAttackerSeat: '1' });
    expect(judgeGatedCall(win, 'resolveBattle', [], attacking).allowed).toBe(true);
    expect(judgeGatedCall(win, 'resolveBattle', [], defending).allowed).toBe(false);
    expect(judgeGatedCall(lost, 'resolveBattle', [], defending).allowed).toBe(true);
    expect(judgeGatedCall(lost, 'resolveBattle', [], attacking).allowed).toBe(false);
  });
});

describe('the learner running their own phases', () => {
  const step = gate({ phases: ['upkeep'] });
  const at = (currentPhase: string) => view({ currentPhase });
  const verdict = (g: LessonGate, to: string, phase: string) => denied(judgeGatedCall(g, 'setPhase', [to], at(phase)));

  it('gate refuses every out-of-order phase control', () => {
    expect(judgeGatedCall(step, 'setPhase', ['upkeep'], at('draw')).allowed).toBe(true);
    expect(verdict(step, 'preparation', 'draw')).toMatchObject({ kind: 'control', control: 'phase-bar', detail: 'phase-skip' });
    expect(verdict(gate({ phases: ['battle'] }), 'draw', 'preparation')).toMatchObject({ detail: 'phase-back' });
    expect(verdict(gate({ phases: ['battle'] }), 'discard', 'preparation')).toMatchObject({ detail: 'phase-skip' });
    // The same turn bar, tried while the step allows no phase move at all.
    expect(verdict(gate(), 'upkeep', 'draw')).toMatchObject({ detail: 'phase-not-now' });
    expect(verdict(gate({ controls: [] }), 'preparation', 'draw')).toMatchObject({ detail: 'phase-not-now' });
  });

  it('calls a move behind the current phase a move back, even where the step allows no phase move', () => {
    expect(verdict(gate(), 'battle', 'discard')).toMatchObject({ detail: 'phase-back' });
    expect(verdict(gate(), 'draw', 'preparation')).toMatchObject({ detail: 'phase-back' });
    // Forward, or with no current phase known, it is still "not now".
    expect(verdict(gate(), 'discard', 'battle')).toMatchObject({ detail: 'phase-not-now' });
    expect(denied(judgeGatedCall(gate(), 'setPhase', ['draw'], view()))).toMatchObject({ detail: 'phase-not-now' });
  });

  it('does not let the phase-bar control stand in for the allowed phase', () => {
    expect(verdict(gate({ phases: ['upkeep'], controls: ['phase-bar'] }), 'preparation', 'draw')).toMatchObject({ detail: 'phase-skip' });
  });

  it('keeps the old judgement when the step names no phases', () => {
    expect(judgeGatedCall(gate({ controls: ['phase-bar'] }), 'setPhase', ['battle'], at('draw')).allowed).toBe(true);
  });

  it('judges the end-turn control as before', () => {
    expect(judgeGatedCall(step, 'endTurn', [], at('discard')).allowed).toBe(false);
    expect(judgeGatedCall(gate({ phases: ['upkeep'], controls: ['end-turn'] }), 'endTurn', [], at('discard')).allowed).toBe(true);
  });
});

describe('a soul chooser limited to some souls', () => {
  const souls = gate({ controls: ['soul-chooser'], souls: ['7'] });

  it('lets through a pick of a soul the gate names', () => {
    expect(judgeGatedCall(souls, 'surrenderSoul', [7n], view()).allowed).toBe(true);
    expect(gateAllowsSoul(souls, '7')).toBe(true);
  });

  it('refuses any other soul, naming the card so the tutor can answer it', () => {
    expect(denied(judgeGatedCall(souls, 'surrenderSoul', [8n], view()))).toEqual({ kind: 'card', cardId: '8', detail: 'soul' });
    expect(gateAllowsSoul(souls, '8')).toBe(false);
  });

  it('allows any soul when the gate names none, and none while the chooser is off', () => {
    expect(gateAllowsSoul(gate({ controls: ['soul-chooser'] }), '8')).toBe(true);
    expect(gateAllowsSoul(gate({ souls: ['7'] }), '7')).toBe(false);
    expect(denied(judgeGatedCall(gate({ souls: ['7'] }), 'surrenderSoul', [7n], view()))).toEqual({ kind: 'control', control: 'soul-chooser' });
  });
});

describe("a Lost Soul's card menu Rescue", () => {
  const rescue = gate({ menus: [{ cardId: '7', items: ['rescue'] }] });

  it('is allowed for a card whose menu names the rescue item, with no soul chooser', () => {
    expect(judgeGatedCall(rescue, 'rescueLostSoul', [7n], view()).allowed).toBe(true);
  });

  it('is refused for any other card, and for a card whose menu has another item', () => {
    expect(denied(judgeGatedCall(rescue, 'rescueLostSoul', [8n], view()))).toEqual({ kind: 'control', control: 'soul-chooser' });
    const other = gate({ menus: [{ cardId: '7', items: ['negated'] }] });
    expect(denied(judgeGatedCall(other, 'rescueLostSoul', [7n], view()))).toEqual({ kind: 'control', control: 'soul-chooser' });
  });

  it('does not open the other soul calls', () => {
    expect(judgeGatedCall(rescue, 'surrenderSoul', [7n], view()).allowed).toBe(false);
  });
});

describe("a card's card menu flip", () => {
  const flip = gate({ menus: [{ cardId: '7', items: ['flip'] }] });

  it('is allowed for a card whose menu names the flip item', () => {
    expect(judgeGatedCall(flip, 'flipCard', [7n], view()).allowed).toBe(true);
  });

  it('is refused as that card for any other card, and for a card whose menu has another item', () => {
    expect(denied(judgeGatedCall(flip, 'flipCard', [8n], view()))).toEqual({ kind: 'card', cardId: '8' });
    const other = gate({ menus: [{ cardId: '7', items: ['negated'] }] });
    expect(denied(judgeGatedCall(other, 'flipCard', [7n], view()))).toEqual({ kind: 'card', cardId: '7' });
    expect(denied(judgeGatedCall(LESSON_GATE_CLOSED, 'flipCard', [7n], view()))).toEqual({ kind: 'card', cardId: '7' });
  });

  it('does not open any other action', () => {
    expect(judgeGatedCall(flip, 'meekCard', [7n], view()).allowed).toBe(false);
  });
});

describe('action priority', () => {
  // Request 31: the learner's ask, pending. 32: the far seat's ask, pending.
  // 33: the learner's ask, granted. 34: the far seat's ask, granted.
  const requests: Record<string, ReturnType<NonNullable<GateTableView['findRequest']>>> = {
    '31': { zone: 'action-priority', action: '', status: 'pending', requesterSeat: 0, targetSeat: 1 },
    '32': { zone: 'action-priority', action: '', status: 'pending', requesterSeat: 1, targetSeat: 0 },
    '33': { zone: 'action-priority', action: '', status: 'approved', requesterSeat: 0, targetSeat: 1 },
    '34': { zone: 'action-priority', action: '', status: 'approved', requesterSeat: 1, targetSeat: 0 },
  };
  const v = view({ findRequest: (id) => requests[id] });

  it('lets the learner ask for priority only when the step opens Priority, and only as the learner', () => {
    expect(judgeGatedCall(gate({ controls: ['priority'] }), 'requestLessonPriority', [10n], v).allowed).toBe(true);
    expect(denied(judgeGatedCall(gate(), 'requestLessonPriority', [10n], v)))
      .toEqual({ kind: 'control', control: 'priority' });
    expect(denied(judgeGatedCall(gate({ controls: ['priority'] }), 'requestLessonPriority', [20n], v)))
      .toEqual({ kind: 'action', detail: 'requestLessonPriority' });
  });

  // Lesson 6's stalemate (Tim, 12/03): they pass, and the learner, with
  // nothing to play, passes the initiative back with "Your init".
  it('lets the learner pass the initiative only when the step opens Your init', () => {
    expect(judgeGatedCall(gate({ controls: ['pass-initiative'] }), 'passInitiative', [], v).allowed).toBe(true);
    expect(denied(judgeGatedCall(gate(), 'passInitiative', [], v)))
      .toEqual({ kind: 'control', control: 'pass-initiative' });
  });

  it("lets the learner grant only the far seat's pending ask, and only when the step opens Grant", () => {
    const grant = gate({ controls: ['grant-priority'] });
    expect(judgeGatedCall(grant, 'approveZoneSearch', [32n], v).allowed).toBe(true);
    expect(denied(judgeGatedCall(gate(), 'approveZoneSearch', [32n], v)))
      .toEqual({ kind: 'control', control: 'grant-priority' });
    // Not the learner's own ask, nor one already granted, nor one unknown.
    for (const id of [31n, 34n, 99n]) {
      expect(denied(judgeGatedCall(grant, 'approveZoneSearch', [id], v)), String(id))
        .toEqual({ kind: 'action', detail: 'approveZoneSearch' });
    }
  });

  it('never lets the learner deny, so the step says its line instead', () => {
    expect(denied(judgeGatedCall(gate({ controls: ['grant-priority'] }), 'denyZoneSearch', [32n], v)))
      .toEqual({ kind: 'action', detail: 'deny-priority' });
  });

  it("lets the learner's client close the learner's own granted ask, with any gate", () => {
    expect(judgeGatedCall(gate(), 'completeZoneSearch', [33n, false], v).allowed).toBe(true);
  });

  it("refuses, without a word, closing the far seat's granted ask", () => {
    expect(denied(judgeGatedCall(gate(), 'completeZoneSearch', [34n, false], v))).toBeNull();
  });
});

describe("a card's ability that searches the far seat's deck (Samuel's)", () => {
  // Card 4 is Samuel, in battle. 5 is Lost Boy in their deck; 6 another card
  // there. Request 41 is the learner's look through their deck.
  const deckCards: Record<string, { zone: string; ownerSeat: 0 | 1 }> = {
    ...cards,
    '5': { zone: 'deck', ownerSeat: 1 },
    '6': { zone: 'deck', ownerSeat: 1 },
  };
  const look = { zone: 'deck', action: '', status: 'approved', requesterSeat: 0 as const, targetSeat: 1 as const };
  const v = view({ findCard: (id) => deckCards[id], findRequest: (id) => (id === '41' ? look : undefined) });
  const searchGate = gate({
    moves: [{ cardId: '5', to: [{ zone: 'land-of-bondage', seat: 1 }] }],
    menus: [{ cardId: '4', items: ['ability'] }],
    search: '5',
  });

  it('lets the ability ask to look through their deck, and nothing else', () => {
    expect(judgeGatedCall(searchGate, 'requestZoneSearch', ['deck'], v).allowed).toBe(true);
    expect(denied(judgeGatedCall(searchGate, 'requestZoneSearch', ['hand'], v)))
      .toEqual({ kind: 'action', detail: 'requestZoneSearch' });
    // No search move: the ability menu of another kind (lesson 3's discard).
    const discardGate = gate({ menus: [{ cardId: '4', items: ['ability'] }] });
    expect(judgeGatedCall(discardGate, 'requestZoneSearch', ['deck'], v).allowed).toBe(false);
  });

  it('judges a card taken from their deck as a move', () => {
    expect(judgeGatedCall(searchGate, 'moveOpponentCard', [41n, 5n, 'land-of-bondage', '', '', ''], v).allowed).toBe(true);
    expect(denied(judgeGatedCall(searchGate, 'moveOpponentCard', [41n, 6n, 'land-of-bondage', '', '', ''], v)))
      .toEqual({ kind: 'card', cardId: '6' });
    expect(denied(judgeGatedCall(searchGate, 'moveOpponentCard', [41n, 5n, 'land-of-bondage', '', '', '10'], v)))
      .toEqual({ kind: 'drop', cardId: '5', zone: 'land-of-bondage', seat: 0 });
    expect(denied(judgeGatedCall(searchGate, 'moveOpponentCard', [41n, 5n, 'discard', '', '', ''], v)))
      .toEqual({ kind: 'drop', cardId: '5', zone: 'discard', seat: 1 });
  });

  it('keeps the look open, without a word, until the card is taken; then closes it', () => {
    expect(denied(judgeGatedCall(searchGate, 'completeZoneSearch', [41n, true], v))).toBeNull();
    const placed: Record<string, { zone: string; ownerSeat: 0 | 1 }> = { ...deckCards, '5': { zone: 'land-of-bondage', ownerSeat: 1 } };
    const after = view({ findCard: (id) => placed[id], findRequest: (id) => (id === '41' ? look : undefined) });
    // The step's move is gone once the card has left the deck.
    expect(judgeGatedCall(gate({ menus: [{ cardId: '4', items: ['ability'] }] }), 'completeZoneSearch', [41n, true], after).allowed).toBe(true);
  });

  it("refuses the window's Shuffle into Deck", () => {
    expect(judgeGatedCall(searchGate, 'shuffleOpponentDeck', [41n], v).allowed).toBe(false);
  });
});

describe('gateActions', () => {
  it('calls through when allowed, and tells onDenied when not', () => {
    const endTurn = vi.fn();
    const drawCard = vi.fn();
    const seen: LessonDenied[] = [];
    let current: LessonGate = { moves: [], controls: [], onDenied: (d) => seen.push(d) };
    const actions = { endTurn, drawCard };
    const gated = gateActions<typeof actions>(['endTurn', 'drawCard'], () => ({ actions, gate: current, view: view() }));

    gated.endTurn!();
    gated.drawCard!();
    expect(endTurn).not.toHaveBeenCalled();
    expect(drawCard).not.toHaveBeenCalled();
    expect(seen).toEqual([
      { kind: 'control', control: 'end-turn' },
      { kind: 'control', control: 'draw' },
    ]);

    // The same wrappers follow the gate as it changes.
    current = { ...current, controls: ['end-turn'] };
    gated.endTurn!();
    expect(endTurn).toHaveBeenCalledTimes(1);
    expect(seen).toHaveLength(2);
  });

  it('sends a double-clicked End Turn once, and says nothing about the second', () => {
    vi.useFakeTimers();
    try {
      const endTurn = vi.fn();
      const seen: LessonDenied[] = [];
      const gate: LessonGate = { moves: [], controls: ['end-turn'], onDenied: (d) => seen.push(d) };
      const actions = { endTurn };
      const gated = gateActions<typeof actions>(['endTurn'], () => ({ actions, gate, view: view() }));

      gated.endTurn!();
      gated.endTurn!();
      expect(endTurn).toHaveBeenCalledTimes(1);
      expect(seen).toEqual([]);

      // The learner's next turn is long after.
      vi.advanceTimersByTime(5000);
      gated.endTurn!();
      expect(endTurn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('reading the table', () => {
  const row = (id: bigint, cardName: string, zone: string, ownerId: bigint, originalOwnerId = ownerId) => ({
    id, cardName, zone, zoneIndex: 0n, posX: '', posY: '', ownerId, originalOwnerId,
  });
  const state = {
    game: { currentTurn: 1n, turnNumber: 2n, currentPhase: 'battle', battleState: 'active', battleAttackerSeat: '1' },
    myPlayer: { id: 10n, seat: 0n },
    opponentPlayer: { id: 20n, seat: 1n },
    myCards: {
      hand: [row(1n, 'Othniel', 'hand', 10n)],
      'land-of-redemption': [row(3n, 'Lost Soul "Lost Boy"', 'land-of-redemption', 10n, 20n)],
    },
    opponentCards: { battle: [{ ...row(5n, 'Asahel', 'battle', 20n), posX: '0.6', posY: '0.5' }] },
    battleAttackerSeat: '1',
  };

  it('gives the gate its view of seats and cards', () => {
    const v = gateViewOf(state);
    expect(v.mySeat).toBe(0);
    expect(v.seatOfPlayer('20')).toBe(1);
    expect(v.seatOfPlayer('0')).toBeUndefined();
    expect(v.findCard('5')).toEqual({ zone: 'battle', ownerSeat: 1 });
    expect(v.findCard('99')).toBeUndefined();
  });

  it('gives the gate each request with the seats it is between', () => {
    const v = gateViewOf({
      ...state,
      zoneSearchRequests: [{ id: 7n, requesterId: 20n, targetPlayerId: 10n, zone: 'action-priority', status: 'pending', action: '' }],
    });
    expect(v.findRequest?.('7')).toEqual({ zone: 'action-priority', action: '', status: 'pending', requesterSeat: 1, targetSeat: 0 });
    expect(v.findRequest?.('8')).toBeUndefined();
  });

  it('gives a lesson its snapshot, with home and owner seats', () => {
    const table = readLessonTable(state, 0.08)!;
    expect(table.turnSeat).toBe(1);
    expect(table.phase).toBe('battle');
    expect(table.battleState).toBe('active');
    expect(table.battleCardRelW).toBe(0.08);
    expect(table.cards.find((c) => c.id === '3')).toMatchObject({ homeSeat: 1, ownerSeat: 0, zone: 'land-of-redemption' });
    expect(table.cards.find((c) => c.id === '5')).toMatchObject({ posX: 0.6, posY: 0.5, ownerSeat: 1 });
    expect(table.cards.find((c) => c.id === '1')).toMatchObject({ posX: null, posY: null });
  });

  it('is null until the game and both seats are there', () => {
    expect(readLessonTable({ ...state, game: undefined })).toBeNull();
    expect(readLessonTable({ ...state, opponentPlayer: undefined })).toBeNull();
  });
});

describe('hosting a lesson', () => {
  const ids = LESSONS.map((e) => e.lesson.id);

  it('knows every registered lesson by its id, first-battle first', () => {
    expect(ids[0]).toBe('first-battle');
    expect(new Set(ids).size).toBe(ids.length);
    for (const { lesson } of LESSONS) {
      expect(getLesson(lesson.id)).toBe(lesson);
      expect(getLessonSetup(lesson.id)?.lessonId).toBe(lesson.id);
    }
  });

  it('knows no other id', () => {
    for (const id of ['nope', '', 'constructor', 'toString', '__proto__', 'length', '0', 'first-battle ', 'First-Battle']) {
      expect(ids, id).not.toContain(id);
      expect(getLesson(id), id).toBeNull();
      expect(getLessonSetup(id), id).toBeNull();
    }
  });

  it('builds for first-battle the setup its own script gives', () => {
    expect(getLessonSetup('first-battle')).toEqual(firstBattleGameSetup());
  });

  it.each(ids)('has a setup the server will accept for %s', (id) => {
    const setup = getLessonSetup(id)!;
    for (const deckData of [setup.deckDataLearner, setup.deckDataOpponent]) {
      const deck = JSON.parse(deckData) as Array<{ cardName: string; cardSet: string; cardImgFile: string }>;
      // The caps in spacetimedb/src/lessonGame.ts.
      expect(deck.length).toBeGreaterThan(0);
      expect(deck.length).toBeLessThanOrEqual(40);
      expect(new TextEncoder().encode(deckData).length).toBeLessThanOrEqual(40 * 1024);
      // Steps name a card by (seat, name), so names are unique per seat.
      expect(new Set(deck.map((c) => c.cardName)).size).toBe(deck.length);
      for (const card of deck) {
        expect(card.cardSet).toBe('Lesson');
        expect(card.cardImgFile.startsWith('/learn/cards/')).toBe(true);
      }
    }
    expect(setup.handSizeLearner).toBeLessThanOrEqual(16);
    expect(setup.handSizeOpponent).toBeLessThanOrEqual(16);
    expect(setup.lessonId.length).toBeLessThanOrEqual(40);
    // The game server seats the learner at 0.
    expect(getLesson(id)!.learnerSeat).toBe(0);
  });
});
