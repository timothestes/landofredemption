// The gate, when a step has the learner act out an ability on the opponent's
// card: the opponent's character, in battle, goes to a discard pile.

import { describe, expect, it } from 'vitest';
import { gateAllowsMove, gateAllowsPickup, judgeGatedCall, type GateTableView, type LessonGate } from '../lessonGate';

const ME = '10';
const THEM = '11';
const GIANT = '7';
const DAGGER = '8';

const view: GateTableView = {
  findCard: (cardId) =>
    cardId === GIANT ? { zone: 'battle', ownerSeat: 1 }
      : cardId === DAGGER ? { zone: 'battle', ownerSeat: 0 }
      : undefined,
  seatOfPlayer: (playerId) => (playerId === ME ? 0 : playerId === THEM ? 1 : undefined),
  mySeat: 0,
  battleAttackerSeat: '0',
};

// Either discard pile: the table sends the card to its owner's pile anyway.
const gate: LessonGate = {
  moves: [{ cardId: GIANT, to: [{ zone: 'discard', seat: 1 }, { zone: 'discard', seat: 0 }] }],
  controls: [],
};

// (cardInstanceId, toZone, zoneIndex, posX, posY, targetOwnerId)
const move = (cardId: string, zone: string, targetOwnerId: string) =>
  judgeGatedCall(gate, 'moveCard', [BigInt(cardId), zone, '', '', '', targetOwnerId], view);

describe('the gate, for the opponent\'s card the learner must discard', () => {
  it('lets the learner pick it up and offers both discard piles', () => {
    expect(gateAllowsPickup(gate, GIANT)).toBe(true);
    expect(gateAllowsMove(gate, GIANT, 'discard', 1)).toBe(true);
    expect(gateAllowsMove(gate, GIANT, 'discard', 0)).toBe(true);
  });

  it('allows the move whichever pile it is dropped on, or with no pile named', () => {
    expect(move(GIANT, 'discard', THEM)).toEqual({ allowed: true });
    expect(move(GIANT, 'discard', ME)).toEqual({ allowed: true });
    // No target owner: the card stays with its owner, the opponent.
    expect(move(GIANT, 'discard', '')).toEqual({ allowed: true });
  });

  it('refuses the same card anywhere else, and any other card', () => {
    expect(move(GIANT, 'territory', THEM)).toEqual({
      allowed: false,
      denied: { kind: 'drop', cardId: GIANT, zone: 'territory', seat: 1 },
    });
    expect(move(GIANT, 'hand', ME)).toMatchObject({ allowed: false, denied: { kind: 'drop' } });
    expect(move(DAGGER, 'discard', ME)).toEqual({ allowed: false, denied: { kind: 'card', cardId: DAGGER } });
  });

  it('with only the opponent\'s pile named, refuses a drop on the learner\'s own', () => {
    const strict: LessonGate = { moves: [{ cardId: GIANT, to: [{ zone: 'discard', seat: 1 }] }], controls: [] };
    expect(judgeGatedCall(strict, 'moveCard', [BigInt(GIANT), 'discard', '', '', '', ME], view)).toEqual({
      allowed: false,
      denied: { kind: 'drop', cardId: GIANT, zone: 'discard', seat: 0 },
    });
  });
});

describe('the gate, for a weapon', () => {
  it('refuses attaching a card to a character: a lesson never names that action', () => {
    const open: LessonGate = { moves: [{ cardId: DAGGER, to: [{ zone: 'battle', seat: 0 }] }], controls: [] };
    expect(judgeGatedCall(open, 'attachCard', [BigInt(DAGGER), BigInt(GIANT)], view)).toEqual({
      allowed: false,
      denied: { kind: 'action', detail: 'attachCard' },
    });
  });
});
