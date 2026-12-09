import { describe, expect, it } from 'vitest';
import { readLessonTable } from '../lessonTable';

const row = (id: bigint, cardName: string, zone: string, ownerId: bigint, more: Record<string, string> = {}) => ({
  id,
  cardName,
  zone,
  zoneIndex: 0n,
  posX: '',
  posY: '',
  ownerId,
  originalOwnerId: ownerId,
  notes: '',
  originZone: '',
  originPosX: '',
  originPosY: '',
  ...more,
});

const state = {
  game: { currentTurn: 0n, turnNumber: 1n, currentPhase: 'battle', battleState: 'active', battleAttackerSeat: '0' },
  myPlayer: { id: 10n, seat: 0n },
  opponentPlayer: { id: 11n, seat: 1n },
  myCards: {
    battle: [
      row(1n, 'Deborah', 'battle', 10n, { posX: '0.6', posY: '0.05', notes: 'Negated', originZone: 'hand' }),
      row(2n, 'Samson', 'battle', 10n, { posX: '0.69', posY: '0.05', originZone: 'territory', originPosX: '0.3', originPosY: '0.4' }),
    ],
    hand: [row(3n, 'Strength', 'hand', 10n)],
  },
  opponentCards: {
    battle: [row(4n, 'Giant', 'battle', 11n, { posX: '0.6', posY: '0.05', notes: 'Prevented' })],
  },
};

describe('reading a lesson table: requests', () => {
  const request = (id: bigint, requesterId: bigint, targetPlayerId: bigint, zone: string, status: string, action = '') =>
    ({ id, requesterId, targetPlayerId, zone, status, action });

  it('reads each request with the seat that made it', () => {
    const snap = readLessonTable({
      ...state,
      zoneSearchRequests: [
        request(7n, 10n, 11n, 'action-priority', 'pending'),
        request(8n, 11n, 10n, 'action-priority', 'approved'),
        request(9n, 10n, 11n, 'deck', 'approved', 'discard_deck_top'),
      ],
    })!;
    expect(snap.requests).toEqual([
      { id: '7', zone: 'action-priority', action: '', status: 'pending', fromSeat: 0 },
      { id: '8', zone: 'action-priority', action: '', status: 'approved', fromSeat: 1 },
      { id: '9', zone: 'deck', action: 'discard_deck_top', status: 'approved', fromSeat: 0 },
    ]);
  });

  it('reads no requests as an empty list', () => {
    expect(readLessonTable(state)!.requests).toEqual([]);
  });
});

describe('reading a lesson table', () => {
  it('carries each card\'s note', () => {
    const cards = readLessonTable(state)!.cards;
    expect(Object.fromEntries(cards.map((c) => [c.name, c.note]))).toEqual({
      Deborah: 'Negated', Samson: '', Strength: '', Giant: 'Prevented',
    });
  });

  it('carries where a card in battle came from', () => {
    const cards = readLessonTable(state)!.cards;
    expect(cards.find((c) => c.name === 'Samson')).toMatchObject({ originZone: 'territory', originPosX: 0.3, originPosY: 0.4 });
    expect(cards.find((c) => c.name === 'Deborah')).toMatchObject({ originZone: 'hand', originPosX: null, originPosY: null });
    expect(cards.find((c) => c.name === 'Strength')).toMatchObject({ originZone: '', originPosX: null, originPosY: null });
  });

  it('reads a row without those fields as a card with no note and no origin', () => {
    const { notes, originZone, originPosX, originPosY, ...bare } = row(5n, 'Honey', 'hand', 10n);
    void notes; void originZone; void originPosX; void originPosY;
    const cards = readLessonTable({ ...state, myCards: { hand: [bare] }, opponentCards: {} })!.cards;
    expect(cards).toEqual([
      expect.objectContaining({ name: 'Honey', note: '', originZone: '', originPosX: null, originPosY: null, attachedTo: '' }),
    ]);
  });

  it("carries each card's isFlipped, and reads a row without it as face up", () => {
    const down = { ...row(2n, 'Ark', 'territory', 10n), isFlipped: true };
    const up = { ...row(6n, 'Temple', 'territory', 10n), isFlipped: false };
    const bare = row(7n, 'Honey', 'hand', 10n);
    const cards = readLessonTable({ ...state, myCards: { territory: [down, up], hand: [bare] }, opponentCards: {} })!.cards;
    expect(Object.fromEntries(cards.map((c) => [c.name, c.isFlipped]))).toEqual({ Ark: true, Temple: false, Honey: false });
  });

  it('carries what a card is attached to: a weapon names its warrior, and nothing else names anything', () => {
    const samson = { ...row(2n, 'Samson', 'territory', 10n), equippedToInstanceId: 0n };
    const dagger = { ...row(6n, 'Dagger', 'territory', 10n), equippedToInstanceId: 2n };
    const cards = readLessonTable({ ...state, myCards: { territory: [samson, dagger] }, opponentCards: {} })!.cards;
    expect(Object.fromEntries(cards.map((c) => [c.name, c.attachedTo]))).toEqual({ Samson: '', Dagger: '2' });
  });
});
