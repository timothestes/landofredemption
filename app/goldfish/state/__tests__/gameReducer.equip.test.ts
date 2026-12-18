import { describe, it, expect } from 'vitest';
import { gameReducer } from '../gameReducer';
import type { GameCard, GameState, GameAction, ZoneId } from '../../types';

function makeCard(overrides: Partial<GameCard>): GameCard {
  return {
    instanceId: 'x',
    cardName: 'X',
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
    zone: 'territory',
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
    deckFormat: 'T1',
    options: { autoRouteLostSouls: false } as any,
    isSpreadHand: false,
  } as unknown as GameState;
}

function act(type: GameAction['type'], payload: GameAction['payload']): GameAction {
  return { id: 'a', type, playerId: 'player1', timestamp: 0, payload };
}

describe('ATTACH_CARD', () => {
  it('sets equippedTo on the weapon', () => {
    const weapon = makeCard({ instanceId: 'w1', posX: 100, posY: 100 });
    const warrior = makeCard({ instanceId: 'h1', posX: 200, posY: 200 });
    const next = gameReducer(makeState([weapon, warrior]), act('ATTACH_CARD', {
      cardInstanceId: 'w1', warriorInstanceId: 'h1',
    }));
    const out = next.zones.territory.find(c => c.instanceId === 'w1');
    expect(out?.equippedTo).toBe('h1');
  });

  it('is a no-op when warrior is missing', () => {
    const weapon = makeCard({ instanceId: 'w1' });
    const state = makeState([weapon]);
    const next = gameReducer(state, act('ATTACH_CARD', {
      cardInstanceId: 'w1', warriorInstanceId: 'missing',
    }));
    expect(next).toBe(state);
  });

  it('pushes history so the attach can be undone', () => {
    const weapon = makeCard({ instanceId: 'w1' });
    const warrior = makeCard({ instanceId: 'h1' });
    const next = gameReducer(makeState([weapon, warrior]), act('ATTACH_CARD', {
      cardInstanceId: 'w1', warriorInstanceId: 'h1',
    }));
    expect(next.history.length).toBe(1);
  });
});

describe('DETACH_CARD', () => {
  it('clears equippedTo', () => {
    const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
    const next = gameReducer(makeState([weapon]), act('DETACH_CARD', { cardInstanceId: 'w1' }));
    const out = next.zones.territory.find(c => c.instanceId === 'w1');
    expect(out?.equippedTo).toBeUndefined();
  });

  it('leaves a weapon under its warrior and an Artifact on top', () => {
    const order = (type: string) => {
      const next = gameReducer(
        makeState([makeCard({ instanceId: 'c', type, equippedTo: 'h' }), makeCard({ instanceId: 'h', type: 'Hero' }), makeCard({ instanceId: 'x' })]),
        act('DETACH_CARD', { cardInstanceId: 'c' }),
      );
      return next.zones.territory.map(c => c.instanceId);
    };
    expect(order('GE')).toEqual(['c', 'h', 'x']);
    expect(order('Artifact')).toEqual(['h', 'x', 'c']);
  });
});

describe('auto-detach', () => {
  // A Hero that is discarded takes its weapon and the Enhancements placed on
  // it to the discard pile. The same when it leaves the table any other way.
  for (const toZone of ['discard', 'banish', 'hand', 'reserve'] as ZoneId[]) {
    it(`discards the weapon and the placed cards when the warrior goes to ${toZone}`, () => {
      const weapon = makeCard({ instanceId: 'w1', type: 'GE', equippedTo: 'h1', notes: 'n' });
      const placed = makeCard({ instanceId: 'p1', type: 'GE', equippedTo: 'h1' });
      const loose = makeCard({ instanceId: 'x1', type: 'GE' });
      const warrior = makeCard({ instanceId: 'h1' });
      const next = gameReducer(makeState([weapon, placed, loose, warrior]), act('MOVE_CARD', {
        cardInstanceId: 'h1', toZone,
      }));
      expect(next.zones.territory.map(c => c.instanceId)).toEqual(['x1']);
      const discarded = next.zones.discard.filter(c => c.instanceId !== 'h1');
      expect(discarded.map(c => c.instanceId)).toEqual(['w1', 'p1']);
      expect(discarded.every(c => c.equippedTo === undefined && c.zone === 'discard' && c.notes === '')).toBe(true);
    });
  }

  it('discards the Covenant on a Book when the temple under the Book is discarded', () => {
    const temple = makeCard({ instanceId: 't1', type: 'Fortress' });
    const book = makeCard({ instanceId: 'b1', type: 'Artifact', equippedTo: 't1' });
    const covenant = makeCard({ instanceId: 'c1', type: 'Covenant', equippedTo: 'b1' });
    const next = gameReducer(makeState([temple, book, covenant]), act('MOVE_CARD', {
      cardInstanceId: 't1', toZone: 'discard' as ZoneId,
    }));
    expect(next.zones.territory).toEqual([]);
    expect(next.zones.discard.map(c => c.instanceId).sort()).toEqual(['b1', 'c1', 't1']);
  });

  it('clears equippedTo on the weapon when the weapon itself leaves territory', () => {
    const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
    const warrior = makeCard({ instanceId: 'h1' });
    const next = gameReducer(makeState([weapon, warrior]), act('MOVE_CARD', {
      cardInstanceId: 'w1', toZone: 'discard' as ZoneId,
    }));
    const outWeapon = next.zones.discard.find(c => c.instanceId === 'w1');
    expect(outWeapon?.equippedTo).toBeUndefined();
  });

  // The bug: the weapon stayed linked to a hero in the deck, so it was hidden
  // and came back with the hero when the hero was searched out.
  for (const type of ['MOVE_TO_TOP_OF_DECK', 'MOVE_TO_BOTTOM_OF_DECK'] as const) {
    it(`${type}: discards the weapon when its warrior goes to the deck`, () => {
      const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
      const warrior = makeCard({ instanceId: 'h1' });
      const next = gameReducer(makeState([weapon, warrior]), act(type, { cardInstanceId: 'h1' }));
      expect(next.zones.deck.find(c => c.instanceId === 'h1')).toBeTruthy();
      expect(next.zones.territory).toEqual([]);
      expect(next.zones.discard.find(c => c.instanceId === 'w1')?.equippedTo).toBeUndefined();
    });

    it(`${type}: clears the weapon's own link when it goes to the deck`, () => {
      const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
      const warrior = makeCard({ instanceId: 'h1' });
      const next = gameReducer(makeState([weapon, warrior]), act(type, { cardInstanceId: 'w1' }));
      expect(next.zones.deck.find(c => c.instanceId === 'w1')?.equippedTo).toBeUndefined();
    });
  }

  it('leaves equippedTo intact when a warrior is repositioned within territory', () => {
    const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
    const warrior = makeCard({ instanceId: 'h1', posX: 100, posY: 100 });
    const next = gameReducer(makeState([weapon, warrior]), act('MOVE_CARD', {
      cardInstanceId: 'h1', toZone: 'territory', posX: 300, posY: 300,
    }));
    const outWeapon = next.zones.territory.find(c => c.instanceId === 'w1');
    expect(outWeapon?.equippedTo).toBe('h1');
  });

  it('unlinks weapon from warrior when the pair is batch-moved out of territory', () => {
    const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
    const warrior = makeCard({ instanceId: 'h1' });
    const next = gameReducer(makeState([weapon, warrior]), act('MOVE_CARDS_BATCH', {
      cardInstanceIds: ['h1', 'w1'],
      toZone: 'discard' as ZoneId,
    }));
    const outWeapon = next.zones.discard.find(c => c.instanceId === 'w1');
    expect(outWeapon?.equippedTo).toBeUndefined();
  });

  it('discards the weapon when the warrior alone is batch-moved to the hand', () => {
    const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
    const warrior = makeCard({ instanceId: 'h1' });
    const next = gameReducer(makeState([weapon, warrior]), act('MOVE_CARDS_BATCH', {
      cardInstanceIds: ['h1'],
      toZone: 'hand' as ZoneId,
    }));
    expect(next.zones.hand.map(c => c.instanceId)).toEqual(['h1']);
    expect(next.zones.territory).toEqual([]);
    expect(next.zones.discard.find(c => c.instanceId === 'w1')?.equippedTo).toBeUndefined();
  });

  // A dragged warrior and what is on it arrive as one batch.
  it('discards the weapon when the pair is batch-moved to the hand', () => {
    const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
    const warrior = makeCard({ instanceId: 'h1' });
    const next = gameReducer(makeState([weapon, warrior]), act('MOVE_CARDS_BATCH', {
      cardInstanceIds: ['h1', 'w1'],
      toZone: 'hand' as ZoneId,
    }));
    expect(next.zones.hand.map(c => c.instanceId)).toEqual(['h1']);
    expect(next.zones.discard.map(c => c.instanceId)).toEqual(['w1']);
    expect(next.zones.discard[0].equippedTo).toBeUndefined();
  });

  it('moves two cards that are not attached to each other where they are sent', () => {
    const weapon = makeCard({ instanceId: 'w1', equippedTo: 'other' });
    const warrior = makeCard({ instanceId: 'h1' });
    const next = gameReducer(makeState([weapon, warrior]), act('MOVE_CARDS_BATCH', {
      cardInstanceIds: ['h1', 'w1'],
      toZone: 'hand' as ZoneId,
    }));
    expect(next.zones.hand.map(c => c.instanceId)).toEqual(['h1', 'w1']);
  });

  it('clears weapon equippedTo when weapon alone is batch-moved out of territory', () => {
    const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
    const warrior = makeCard({ instanceId: 'h1' });
    const next = gameReducer(makeState([weapon, warrior]), act('MOVE_CARDS_BATCH', {
      cardInstanceIds: ['w1'],
      toZone: 'banish' as ZoneId,
    }));
    const outWeapon = next.zones.banish.find(c => c.instanceId === 'w1');
    expect(outWeapon?.equippedTo).toBeUndefined();
  });
});

describe('FLIP_CARD on an attached Artifact', () => {
  const temple = () => makeCard({ instanceId: 'temple', type: 'Fortress', posX: 400, posY: 300 });
  const inTerritory = (state: GameState, id: string) => state.zones.territory.find(c => c.instanceId === id)!;

  it('takes it off its holder when it is turned face down, near where it was drawn, on top', () => {
    const artifact = makeCard({ instanceId: 'a1', type: 'Artifact', equippedTo: 'temple', posX: 0, posY: 0 });
    const next = gameReducer(makeState([artifact, temple()]), act('FLIP_CARD', { cardInstanceId: 'a1' }));
    const out = inTerritory(next, 'a1');
    expect(out.isFlipped).toBe(true);
    expect(out.equippedTo).toBeUndefined();
    expect(out.posX).toBeCloseTo(400 + 120 * 0.18);
    expect(out.posY).toBeCloseTo(300 + 168 * 0.18);
    expect(next.zones.territory.map(c => c.instanceId)).toEqual(['temple', 'a1']);
  });

  it('takes the Covenants off a Book that is turned face down', () => {
    const next = gameReducer(makeState([
      makeCard({ instanceId: 'cov1', type: 'Covenant', equippedTo: 'book' }),
      makeCard({ instanceId: 'cov2', type: 'Covenant', equippedTo: 'book' }),
      makeCard({ instanceId: 'book', type: 'Artifact', equippedTo: 'temple' }),
      temple(),
    ]), act('FLIP_CARD', { cardInstanceId: 'book' }));
    for (const id of ['book', 'cov1', 'cov2']) expect(inTerritory(next, id).equippedTo).toBeUndefined();
    expect(inTerritory(next, 'cov1').isFlipped).toBe(false);
    const xs = ['temple', 'book', 'cov1', 'cov2'].map(id => inTerritory(next, id).posX!);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(new Set(xs).size).toBe(4);
  });

  it('puts a Covenant on a nested Book beside the temple, not at its own old spot', () => {
    const next = gameReducer(makeState([
      makeCard({ instanceId: 'cov1', type: 'Covenant', equippedTo: 'book', posX: 5, posY: 5 }),
      makeCard({ instanceId: 'book', type: 'Artifact', equippedTo: 'temple', posX: 10, posY: 10 }),
      temple(),
    ]), act('FLIP_CARD', { cardInstanceId: 'cov1' }));
    const out = inTerritory(next, 'cov1');
    expect(out.equippedTo).toBeUndefined();
    expect(out.posX).toBeCloseTo(400 + 120 * 0.36);
    expect(out.posY).toBeCloseTo(300 + 168 * 0.36);
    expect(inTerritory(next, 'book').equippedTo).toBe('temple');
  });

  it('leaves I Am Refuge on its warrior when it is turned face down', () => {
    const refuge = makeCard({ instanceId: 'r1', cardName: 'I Am Refuge', type: 'Covenant', equippedTo: 'h1' });
    const next = gameReducer(makeState([refuge, makeCard({ instanceId: 'h1', type: 'Hero' })]), act('FLIP_CARD', { cardInstanceId: 'r1' }));
    expect(inTerritory(next, 'r1').equippedTo).toBe('h1');
  });

  it('leaves a weapon on its warrior when the weapon is turned face down', () => {
    const weapon = makeCard({ instanceId: 'w1', type: 'GE', equippedTo: 'h1' });
    const next = gameReducer(makeState([weapon, makeCard({ instanceId: 'h1' })]), act('FLIP_CARD', { cardInstanceId: 'w1' }));
    expect(inTerritory(next, 'w1').equippedTo).toBe('h1');
  });

  it('leaves an unattached Artifact where it is', () => {
    const artifact = makeCard({ instanceId: 'a1', type: 'Artifact', posX: 50, posY: 60 });
    const next = gameReducer(makeState([artifact]), act('FLIP_CARD', { cardInstanceId: 'a1' }));
    expect(inTerritory(next, 'a1')).toMatchObject({ posX: 50, posY: 60, isFlipped: true });
  });
});

describe('LOB cascade', () => {
  it('MOVE_CARD sends a warrior to LOB and cascades its weapons to discard', () => {
    const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
    const warrior = makeCard({ instanceId: 'h1' });
    const next = gameReducer(makeState([weapon, warrior]), act('MOVE_CARD', {
      cardInstanceId: 'h1',
      toZone: 'land-of-bondage' as ZoneId,
    }));
    expect(next.zones['land-of-bondage'].find(c => c.instanceId === 'h1')).toBeTruthy();
    expect(next.zones.discard.find(c => c.instanceId === 'w1')).toBeTruthy();
    expect(next.zones.territory.find(c => c.instanceId === 'w1')).toBeUndefined();
  });

  it('MOVE_CARDS_BATCH routing: warrior to LOB, weapon to discard when both in batch', () => {
    const weapon = makeCard({ instanceId: 'w1', equippedTo: 'h1' });
    const warrior = makeCard({ instanceId: 'h1' });
    const next = gameReducer(makeState([weapon, warrior]), act('MOVE_CARDS_BATCH', {
      cardInstanceIds: ['h1', 'w1'],
      toZone: 'land-of-bondage' as ZoneId,
    }));
    expect(next.zones['land-of-bondage'].find(c => c.instanceId === 'h1')).toBeTruthy();
    expect(next.zones.discard.find(c => c.instanceId === 'w1')).toBeTruthy();
    expect(next.zones['land-of-bondage'].find(c => c.instanceId === 'w1')).toBeUndefined();
  });
});
