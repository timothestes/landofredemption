import { describe, it, expect } from 'vitest';
import { gameReducer, undoAction } from '../gameReducer';
import type { GameCard, GameState, GameAction, ZoneId } from '../../types';

function makeCard(overrides: Partial<GameCard> & { instanceId: string }): GameCard {
  const zone: ZoneId = overrides.zone ?? 'territory';
  return {
    cardName: overrides.instanceId,
    cardSet: 'T',
    cardImgFile: 'X',
    type: 'Hero',
    brigade: '',
    strength: '',
    toughness: '',
    specialAbility: '',
    identifier: '',
    reference: '',
    alignment: '',
    isMeek: false,
    counters: [],
    isFlipped: false,
    isToken: false,
    zone,
    ownerId: 'player1',
    notes: '',
    ...overrides,
  };
}

function makeState(cards: GameCard[]): GameState {
  const zones: GameState['zones'] = {
    deck: [], hand: [], reserve: [], discard: [], paragon: [],
    'land-of-bondage': [], 'soul-deck': [], territory: [], 'land-of-redemption': [], banish: [],
    battle: [],
  };
  for (const c of cards) zones[c.zone].push(c);
  return {
    zones,
    history: [],
    turn: 1,
    phase: 'preparation',
    drawnThisTurn: false,
    deckName: 'Test',
    format: 'T1',
    options: { autoRouteLostSouls: false } as any,
    isSpreadHand: false,
  } as unknown as GameState;
}

function arrange(state: GameState, positions: Record<string, { posX: number; posY: number }>): GameState {
  const action: GameAction = {
    id: 'a', type: 'ARRANGE_TERRITORY', playerId: 'player1', timestamp: 0,
    payload: { cardInstanceIds: Object.keys(positions), positions },
  };
  return gameReducer(state, action);
}

const ids = (cards: GameCard[]) => cards.map(c => c.instanceId);

describe('ARRANGE_TERRITORY', () => {
  it('moves listed cards to their new spots and paints them in the given order', () => {
    const state = makeState([
      makeCard({ instanceId: 'a', posX: 500, posY: 500 }),
      makeCard({ instanceId: 'b', posX: 400, posY: 400 }),
    ]);
    const next = arrange(state, { b: { posX: 8, posY: 24 }, a: { posX: 114, posY: 24 } });
    expect(ids(next.zones.territory)).toEqual(['b', 'a']);
    expect(next.zones.territory[0]).toMatchObject({ instanceId: 'b', posX: 8, posY: 24 });
    expect(next.zones.territory[1]).toMatchObject({ instanceId: 'a', posX: 114, posY: 24 });
  });

  it('leaves an attached weapon linked to its warrior, after the listed cards', () => {
    const state = makeState([
      makeCard({ instanceId: 'w', type: 'GE', equippedTo: 'h' }),
      makeCard({ instanceId: 'h', posX: 300, posY: 300 }),
    ]);
    const next = arrange(state, { h: { posX: 26, posY: 49 } });
    expect(ids(next.zones.territory)).toEqual(['h', 'w']);
    expect(next.zones.territory[1]).toMatchObject({ instanceId: 'w', equippedTo: 'h' });
    expect(next.zones.territory[1].posX).toBeUndefined();
  });

  it('keeps meek, counters and face of every card', () => {
    const state = makeState([
      makeCard({ instanceId: 'a', isMeek: true, isFlipped: true, counters: [{ color: 'red', count: 2 } as any] }),
    ]);
    const next = arrange(state, { a: { posX: 8, posY: 24 } });
    expect(next.zones.territory[0]).toMatchObject({ isMeek: true, isFlipped: true, counters: [{ color: 'red', count: 2 }] });
  });

  it('ignores listed cards that are not in Territory', () => {
    const state = makeState([
      makeCard({ instanceId: 'a', posX: 100, posY: 100 }),
      makeCard({ instanceId: 'x', zone: 'battle', posX: 50, posY: 50 }),
    ]);
    const next = arrange(state, { x: { posX: 8, posY: 24 }, a: { posX: 114, posY: 24 } });
    expect(next.zones.battle[0]).toMatchObject({ instanceId: 'x', posX: 50, posY: 50 });
    expect(ids(next.zones.territory)).toEqual(['a']);
  });

  it('is one Undo step', () => {
    const state = makeState([
      makeCard({ instanceId: 'a', posX: 500, posY: 500 }),
      makeCard({ instanceId: 'b', posX: 400, posY: 400 }),
    ]);
    const next = arrange(state, { b: { posX: 8, posY: 24 }, a: { posX: 114, posY: 24 } });
    expect(next.history).toHaveLength(1);
    const undone = undoAction(next);
    expect(ids(undone.zones.territory)).toEqual(['a', 'b']);
    expect(undone.zones.territory[0]).toMatchObject({ posX: 500, posY: 500 });
  });
});
