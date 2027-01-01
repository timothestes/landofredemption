// app/goldfish/state/__tests__/gameReducer.customAbilities.test.ts
import { describe, it, expect } from 'vitest';
import { gameReducer } from '../gameReducer';
import { actions as gameActions } from '../gameActions';
import { getEffectiveAbilities } from '@/lib/cards/cardAbilities';
import type { GameCard, GameState, GameAction } from '../../types';

function makeCard(overrides: Partial<GameCard>): GameCard {
  return {
    instanceId: 'source-1',
    // Registry keys match cardName (which carries the set suffix). The
    // identifier field is a taxonomy descriptor from carddata and is NOT the
    // lookup key — set it to a representative value so tests mirror real data.
    cardName: 'Two Possessed (GoC)',
    cardSet: 'GoC',
    cardImgFile: 'two-possessed.png',
    type: 'EC',
    brigade: '',
    strength: '',
    toughness: '',
    specialAbility: '',
    identifier: 'Generic, Demon',
    reference: '',
    alignment: 'Evil',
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

function act(cardInstanceId: string, abilityIndex: number): GameAction {
  return {
    id: 'a',
    type: 'EXECUTE_CARD_ABILITY',
    playerId: 'player1',
    timestamp: 0,
    payload: { cardInstanceId, abilityIndex },
  };
}

describe('EXECUTE_CARD_ABILITY — spawn_token', () => {
  it('Two Possessed spawns 2 Violent Possessor Tokens in the same zone', () => {
    const source = makeCard({ zone: 'territory', cardName: 'Two Possessed (GoC)' });
    const state = makeState([source]);

    const next = gameReducer(state, act('source-1', 0));

    expect(next.zones.territory).toHaveLength(3); // source + 2 tokens
    const tokens = next.zones.territory.filter(c => c.isToken);
    expect(tokens).toHaveLength(2);
    expect(tokens.every(t => t.cardName === 'Violent Possessor Token')).toBe(true);
    expect(tokens.every(t => t.ownerId === 'player1')).toBe(true);
    expect(tokens[0].instanceId).not.toEqual(tokens[1].instanceId);
    expect(tokens[0].instanceId).not.toEqual('source-1');
  });

  it('spawning in a row cascades onto fresh slots instead of stacking', () => {
    const source = makeCard({ zone: 'territory', cardName: 'Two Possessed (GoC)', posX: 200, posY: 200 });
    const state = makeState([source]);

    // First spawn (2 tokens), then a second spawn from the same source.
    const after1 = gameReducer(state, act('source-1', 0));
    const after2 = gameReducer(after1, act('source-1', 0));

    const tokens = after2.zones.territory.filter(c => c.isToken);
    expect(tokens).toHaveLength(4);

    // Every token occupies a distinct position — no two tokens share a slot.
    const positions = tokens.map(t => `${t.posX},${t.posY}`);
    expect(new Set(positions).size).toBe(4);
  });

  it('single-count ability spawns exactly one token', () => {
    const source = makeCard({ cardName: 'The Proselytizers (GoC)' });
    const state = makeState([source]);

    const next = gameReducer(state, act('source-1', 0));

    const tokens = next.zones.territory.filter(c => c.isToken);
    expect(tokens).toHaveLength(1);
    expect(tokens[0].cardName).toBe('Proselyte Token');
  });

  it('spawn from a non-play zone is blocked (cards in hand cannot trigger abilities)', () => {
    const source = makeCard({ zone: 'hand', cardName: 'The Proselytizers (GoC)' });
    const state = makeState([source]);

    const next = gameReducer(state, act('source-1', 0));

    // No tokens spawned anywhere; state reference unchanged.
    expect(next).toBe(state);
  });

  it('spawn from land-of-bondage always lands in Territory (default target zone)', () => {
    const source = makeCard({ zone: 'land-of-bondage', cardName: 'The Proselytizers (GoC)' });
    const state = makeState([source]);

    const next = gameReducer(state, act('source-1', 0));

    // Regardless of source zone, default target is Territory (the visible
    // free-form play area). Registry can override via ability.defaultZone.
    const tokens = next.zones.territory.filter(c => c.isToken);
    expect(tokens).toHaveLength(1);
    expect(next.zones['land-of-bondage'].filter(c => c.isToken)).toHaveLength(0);
  });

  it('unknown source instanceId is a no-op (returns same state reference)', () => {
    const state = makeState([makeCard({})]);
    const next = gameReducer(state, act('does-not-exist', 0));
    expect(next).toBe(state);
  });

  it('out-of-range abilityIndex is a no-op (returns same state reference)', () => {
    const source = makeCard({ cardName: 'Two Possessed (GoC)' });
    const state = makeState([source]);
    const next = gameReducer(state, act('source-1', 99));
    expect(next).toBe(state);
  });

  it('card with no registered abilities is a no-op', () => {
    const source = makeCard({ cardName: 'No Such Ability Card' });
    const state = makeState([source]);
    const next = gameReducer(state, act('source-1', 0));
    expect(next).toBe(state);
  });

  it('ownerId is inherited from source (player2 source → player2 tokens)', () => {
    const source = makeCard({ ownerId: 'player2', cardName: 'The Proselytizers (GoC)' });
    const state = makeState([source]);
    const next = gameReducer(state, act('source-1', 0));
    const tokens = next.zones.territory.filter(c => c.isToken);
    expect(tokens).toHaveLength(1);
    expect(tokens[0].ownerId).toBe('player2');
  });

  it('spawning pushes history so the spawn can be undone', () => {
    const source = makeCard({ cardName: 'Two Possessed (GoC)' });
    const state = makeState([source]);

    const next = gameReducer(state, act('source-1', 0));

    // 2 tokens spawned
    expect(next.zones.territory.filter(c => c.isToken)).toHaveLength(2);
    // History gained exactly one entry — the pre-spawn snapshot
    expect(next.history.length).toBe(state.history.length + 1);
  });
});

describe("EXECUTE_CARD_ABILITY — discard_opponent_deck (goldfish no-op)", () => {
  it('returns the same state reference when Delivered is activated', () => {
    const source = makeCard({
      cardName: 'Delivered',
      cardSet: 'PoC',
      type: 'GE/EE',
      identifier: '',
      alignment: 'Neutral',
      zone: 'territory',
    });
    const state = makeState([source]);

    const next = gameReducer(state, act('source-1', 0));

    // Single-player goldfish: no opponent → ability is a no-op.
    // Reducer must return the same state reference (no clone, no history push).
    expect(next).toBe(state);
  });
});

describe('imitate_lost_soul', () => {
  it('swaps cardImgFile and sets imitatingName when target has registered art', () => {
    const source = makeCard({
      instanceId: 'src',
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      cardImgFile: '23-Lost-Soul-Imitate-R',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const target = makeCard({
      instanceId: 'tgt',
      cardName: 'Lost Soul "Awake" [Ephesians 5:14 - TPC]',
      cardImgFile: 'awake-original',
      reference: 'Ephesians 5:14',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const initial = makeState([source, target]);
    const next = gameReducer(initial, gameActions.imitateLostSoul('src', 'tgt'));
    const updatedSource = next.zones['land-of-bondage'].find(c => c.instanceId === 'src')!;
    expect(updatedSource.cardImgFile).toBe('/imitate-souls/cards/awake.jpg');
    // imitatingName stores the FULL target cardName so the menu can resolve
    // inherited abilities. simplifyLostSoulName() is applied at render time.
    expect(updatedSource.imitatingName).toBe('Lost Soul "Awake" [Ephesians 5:14 - TPC]');
  });

  it('leaves cardImgFile unchanged and sets imitatingName when target has no registered art', () => {
    const source = makeCard({
      instanceId: 'src',
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      cardImgFile: '23-Lost-Soul-Imitate-R',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const target = makeCard({
      instanceId: 'tgt',
      cardName: 'Lost Soul Matthew 19:23 (Speed Bump)',
      cardImgFile: 'speed-bump-original',
      reference: 'Matthew 19:23',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const initial = makeState([source, target]);
    const next = gameReducer(initial, gameActions.imitateLostSoul('src', 'tgt'));
    const updatedSource = next.zones['land-of-bondage'].find(c => c.instanceId === 'src')!;
    expect(updatedSource.cardImgFile).toBe('23-Lost-Soul-Imitate-R');
    expect(updatedSource.imitatingName).toBe('Lost Soul Matthew 19:23 (Speed Bump)');
  });

  it('stop_imitating reverts cardImgFile and clears imitatingName', () => {
    const source = makeCard({
      instanceId: 'src',
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      cardImgFile: '/imitate-souls/cards/awake.jpg',
      imitatingName: 'Lost Soul "Awake" [Ephesians 5:14 - TPC]',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const initial = makeState([source]);
    const next = gameReducer(initial, gameActions.stopImitatingLostSoul('src'));
    const updatedSource = next.zones['land-of-bondage'].find(c => c.instanceId === 'src')!;
    expect(updatedSource.cardImgFile).toBe('23-Lost-Soul-Imitate-R');
    expect(updatedSource.imitatingName).toBe('');
  });

  it('rejects non-Lost-Soul target', () => {
    const source = makeCard({
      instanceId: 'src',
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      cardImgFile: '23-Lost-Soul-Imitate-R',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const target = makeCard({
      instanceId: 'tgt',
      cardName: 'Mayhem',
      type: 'Evil Card',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const initial = makeState([source, target]);
    const next = gameReducer(initial, gameActions.imitateLostSoul('src', 'tgt'));
    expect(next).toBe(initial);
  });

  it('rejects target outside Land of Bondage', () => {
    const source = makeCard({
      instanceId: 'src',
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      cardImgFile: '23-Lost-Soul-Imitate-R',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const target = makeCard({
      instanceId: 'tgt',
      cardName: 'Lost Soul "Awake" [Ephesians 5:14 - TPC]',
      type: 'Lost Soul',
      zone: 'deck',
      ownerId: 'player1',
    });
    const initial = makeState([source, target]);
    const next = gameReducer(initial, gameActions.imitateLostSoul('src', 'tgt'));
    expect(next).toBe(initial);
  });

  it('rejects when source is not an Imitate Lost Soul', () => {
    const notImitate = makeCard({
      instanceId: 'src',
      cardName: 'Lost Soul "Awake" [Ephesians 5:14 - TPC]',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const target = makeCard({
      instanceId: 'tgt',
      cardName: 'Lost Soul "Forsaken" [Hebrews 10:25]',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const initial = makeState([notImitate, target]);
    const next = gameReducer(initial, gameActions.imitateLostSoul('src', 'tgt'));
    expect(next).toBe(initial);
  });

  it('re-imitate overwrites prior imitation', () => {
    const source = makeCard({
      instanceId: 'src',
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      cardImgFile: '/imitate-souls/cards/awake.jpg',
      imitatingName: 'Lost Soul "Awake" [Ephesians 5:14 - TPC]',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const target = makeCard({
      instanceId: 'tgt',
      cardName: 'Lost Soul "Forsaken" [Hebrews 10:25]',
      reference: 'Hebrews 10:25',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const initial = makeState([source, target]);
    const next = gameReducer(initial, gameActions.imitateLostSoul('src', 'tgt'));
    const updatedSource = next.zones['land-of-bondage'].find(c => c.instanceId === 'src')!;
    expect(updatedSource.cardImgFile).toBe('/imitate-souls/cards/forsaken.jpg');
    expect(updatedSource.imitatingName).toBe('Lost Soul "Forsaken" [Hebrews 10:25]');
  });

  it('rejects O.T. Lost Soul target (Imitate restricts to N.T. souls)', () => {
    const source = makeCard({
      instanceId: 'src',
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      cardImgFile: '23-Lost-Soul-Imitate-R',
      reference: 'III John 1:11',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const otTarget = makeCard({
      instanceId: 'tgt',
      cardName: 'Lost Soul "Accusers" [Ezra 4:6]',
      reference: 'Ezra 4:6',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const initial = makeState([source, otTarget]);
    const next = gameReducer(initial, gameActions.imitateLostSoul('src', 'tgt'));
    expect(next).toBe(initial);
  });

  it('re-imitate from art-supported to unsupported soul reverts art to canonical (regression)', () => {
    // Regression: previously the reducer fell back to source.cardImgFile when
    // the target had no registered art, leaving the stale awake.jpg in place
    // AND hiding the label (since cardImgFile !== canonical). The fix is to
    // fall back to the canonical Imitate art instead.
    const source = makeCard({
      instanceId: 'src',
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      cardImgFile: '/imitate-souls/cards/awake.jpg',  // already imitating Awake
      imitatingName: 'Lost Soul "Awake" [Ephesians 5:14 - TPC]',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const target = makeCard({
      instanceId: 'tgt',
      cardName: 'Lost Soul Matthew 19:23 (Speed Bump)',  // no art available
      reference: 'Matthew 19:23',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const initial = makeState([source, target]);
    const next = gameReducer(initial, gameActions.imitateLostSoul('src', 'tgt'));
    const updatedSource = next.zones['land-of-bondage'].find(c => c.instanceId === 'src')!;
    expect(updatedSource.cardImgFile).toBe('23-Lost-Soul-Imitate-R');  // canonical, not awake.jpg
    expect(updatedSource.imitatingName).toBe('Lost Soul Matthew 19:23 (Speed Bump)');
  });

  it('clears imitation and restores canonical art when the card leaves LoB', () => {
    const source = makeCard({
      instanceId: 'src',
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      cardImgFile: '/imitate-souls/cards/awake.jpg',
      imitatingName: 'Lost Soul "Awake" [Ephesians 5:14 - TPC]',
      type: 'Lost Soul',
      zone: 'land-of-bondage',
      ownerId: 'player1',
    });
    const initial = makeState([source]);
    // Move from LoB to deck (simulates shuffle / rescue back to deck).
    const next = gameReducer(initial, gameActions.moveCard('src', 'deck'));
    const moved = next.zones.deck.find(c => c.instanceId === 'src')!;
    expect(moved.imitatingName).toBe('');
    expect(moved.cardImgFile).toBe('23-Lost-Soul-Imitate-R');
  });
});

describe('getEffectiveAbilities — Imitate inherits the imitated soul abilities', () => {
  it('returns base + imitated abilities (filtered to avoid nested imitate_lost_soul)', () => {
    const card = {
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      imitatingName: 'Lost Soul "Lawless" [Hebrews 12:8]',  // has reveal_own_deck count:6
    };
    const abilities = getEffectiveAbilities(card);
    // First entry is the source card's own imitate_lost_soul, then inherited.
    expect(abilities[0]?.type).toBe('imitate_lost_soul');
    expect(abilities[1]).toEqual({ type: 'reveal_own_deck', position: 'top', count: 6, lostSoulsInPlay: true });
    expect(abilities[2]).toEqual({ type: 'reveal_opponent_deck', position: 'top', count: 6, lostSoulsInPlay: true });
    expect(abilities).toHaveLength(3);
  });

  it('drops nested imitate_lost_soul so chained imitation does not duplicate the Imitate item', () => {
    const card = {
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      imitatingName: 'Lost Soul "Imitate" [III John 1:11]  [AB - RoJ]',  // silly but legal
    };
    const abilities = getEffectiveAbilities(card);
    expect(abilities).toHaveLength(1);
    expect(abilities[0]?.type).toBe('imitate_lost_soul');
  });

  it('returns just the base abilities when imitatingName is empty', () => {
    const card = {
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      imitatingName: '',
    };
    const abilities = getEffectiveAbilities(card);
    expect(abilities).toHaveLength(1);
    expect(abilities[0]?.type).toBe('imitate_lost_soul');
  });
});

describe('RESURRECT_HEROES', () => {
  function resurrect(cardInstanceIds: string[]): GameAction {
    return {
      id: 'r',
      type: 'RESURRECT_HEROES',
      playerId: 'player1',
      timestamp: 0,
      payload: { cardInstanceIds },
    };
  }

  it('moves selected Heroes from discard into territory, owner preserved', () => {
    const hero1 = makeCard({ instanceId: 'h1', cardName: 'Aaron (Di)', type: 'Hero', zone: 'discard' });
    const hero2 = makeCard({ instanceId: 'h2', cardName: 'David (Roots)', type: 'Hero', zone: 'discard' });
    const state = makeState([hero1, hero2]);

    const next = gameReducer(state, resurrect(['h1', 'h2']));

    expect(next.zones.discard).toHaveLength(0);
    expect(next.zones.territory).toHaveLength(2);
    expect(next.zones.territory.every(c => c.ownerId === 'player1')).toBe(true);
    expect(next.zones.territory.every(c => typeof c.posX === 'number')).toBe(true);
  });

  it('accepts dual-alignment "contains Hero" types', () => {
    const dual = makeCard({ instanceId: 'd1', cardName: 'Dual', type: 'Hero/Evil Character', zone: 'discard' });
    const state = makeState([dual]);

    const next = gameReducer(state, resurrect(['d1']));

    expect(next.zones.discard).toHaveLength(0);
    expect(next.zones.territory).toHaveLength(1);
  });

  it('ignores non-Hero ids in the discard pile', () => {
    const hero = makeCard({ instanceId: 'h1', cardName: 'Aaron (Di)', type: 'Hero', zone: 'discard' });
    const evil = makeCard({ instanceId: 'e1', cardName: 'Evil One', type: 'Evil Character', zone: 'discard' });
    const state = makeState([hero, evil]);

    const next = gameReducer(state, resurrect(['h1', 'e1']));

    expect(next.zones.territory).toHaveLength(1);
    expect(next.zones.territory[0].instanceId).toBe('h1');
    // The non-Hero stays in discard.
    expect(next.zones.discard.map(c => c.instanceId)).toEqual(['e1']);
  });

  it('is a no-op (same state reference) when nothing valid is selected', () => {
    const evil = makeCard({ instanceId: 'e1', cardName: 'Evil One', type: 'Evil Character', zone: 'discard' });
    const state = makeState([evil]);

    expect(gameReducer(state, resurrect(['e1']))).toBe(state);
    expect(gameReducer(state, resurrect([]))).toBe(state);
  });

  it('takes any card the ability names, and discards the card that says so', () => {
    const outpost = makeCard({ instanceId: 'o1', cardName: 'Philistine Outpost (I/J+)', type: 'Fortress', zone: 'territory' });
    const evil = makeCard({ instanceId: 'e1', cardName: 'Evil One', type: 'Evil Character', zone: 'discard' });
    const state = makeState([outpost, evil]);
    const abilityIndex = getEffectiveAbilities(outpost).findIndex((a) => a.type === 'resurrect_heroes');

    const action = resurrect(['e1']);
    const next = gameReducer(state, { ...action, payload: { ...action.payload, cardInstanceId: 'o1', abilityIndex } });

    expect(next.zones.territory.map((c) => c.instanceId)).toEqual(['e1']);
    expect(next.zones.discard.map((c) => c.instanceId)).toEqual(['o1']);
  });

  it('does not resurrect Heroes that are not in the discard pile', () => {
    const heroInPlay = makeCard({ instanceId: 'h1', cardName: 'Aaron (Di)', type: 'Hero', zone: 'territory' });
    const state = makeState([heroInPlay]);

    // h1 is in territory, not discard — selecting it should change nothing.
    expect(gameReducer(state, resurrect(['h1']))).toBe(state);
  });
});

describe('EXECUTE_CARD_ABILITY — discard_bottom_of_deck (The Gates of Hell)', () => {
  it('discards the bottom card of deck when it is not a Lost Soul', () => {
    const source = makeCard({ instanceId: 'goh', cardName: 'The Gates of Hell (GoC)', zone: 'territory' });
    const top = makeCard({ instanceId: 'd1', cardName: 'Top Card', zone: 'deck' });
    const bottom = makeCard({ instanceId: 'd2', cardName: 'Bottom Card', zone: 'deck', isFlipped: true });
    const state = makeState([source, top, bottom]);

    const next = gameReducer(state, act('goh', 0));

    expect(next.zones.deck.map(c => c.instanceId)).toEqual(['d1']);
    expect(next.zones.discard.map(c => c.instanceId)).toEqual(['d2']);
    expect(next.zones.discard[0].isFlipped).toBe(false);
    expect(next.zones['land-of-bondage']).toHaveLength(0);
  });

  it('plays the bottom card into the Land of Bondage when it is a Lost Soul', () => {
    const source = makeCard({ instanceId: 'goh', cardName: 'The Gates of Hell', zone: 'territory' });
    const top = makeCard({ instanceId: 'd1', cardName: 'Top Card', zone: 'deck' });
    const soul = makeCard({ instanceId: 'ls1', cardName: 'Lost Soul Romans 3:23', type: 'Lost Soul', zone: 'deck', isFlipped: true });
    const state = makeState([source, top, soul]);

    const next = gameReducer(state, act('goh', 0));

    expect(next.zones.deck.map(c => c.instanceId)).toEqual(['d1']);
    expect(next.zones.discard).toHaveLength(0);
    expect(next.zones['land-of-bondage'].map(c => c.instanceId)).toEqual(['ls1']);
    expect(next.zones['land-of-bondage'][0].isFlipped).toBe(false);
    expect(next.zones['land-of-bondage'][0].zone).toBe('land-of-bondage');
  });

  it('is a no-op (same state reference) when the deck is empty', () => {
    const source = makeCard({ instanceId: 'goh', cardName: 'The Gates of Hell [2024 - 2nd Place]', zone: 'territory' });
    const state = makeState([source]);

    expect(gameReducer(state, act('goh', 0))).toBe(state);
  });

  it('all three Gates of Hell variants are registered', () => {
    for (const name of ['The Gates of Hell', 'The Gates of Hell (GoC)', 'The Gates of Hell [2024 - 2nd Place]']) {
      expect(getEffectiveAbilities({ cardName: name })).toEqual([{ type: 'discard_bottom_of_deck' }]);
    }
  });
});

describe('EXECUTE_CARD_ABILITY — discard_top_of_deck (Jephthah)', () => {
  it('discards the top card of deck, face up', () => {
    const source = makeCard({ instanceId: 'jep', cardName: 'Jephthah (J)', zone: 'territory' });
    const top = makeCard({ instanceId: 'd1', cardName: 'Top Card', zone: 'deck', isFlipped: true });
    const next = makeCard({ instanceId: 'd2', cardName: 'Next Card', zone: 'deck', isFlipped: true });
    const state = makeState([source, top, next]);

    const result = gameReducer(state, act('jep', 0));

    expect(result.zones.deck.map(c => c.instanceId)).toEqual(['d2']);
    expect(result.zones.discard.map(c => c.instanceId)).toEqual(['d1']);
    expect(result.zones.discard[0].isFlipped).toBe(false);
    expect(result.zones.discard[0].zone).toBe('discard');
  });

  it('plays a Lost Soul on top into the Land of Bondage instead of discarding it', () => {
    const source = makeCard({ instanceId: 'jep', cardName: 'Jephthah (Pa)', zone: 'territory' });
    const soul = makeCard({ instanceId: 'ls1', cardName: 'Lost Soul Romans 3:23', type: 'Lost Soul', zone: 'deck', isFlipped: true });
    const state = makeState([source, soul]);

    const result = gameReducer(state, act('jep', 0));

    expect(result.zones.discard).toHaveLength(0);
    expect(result.zones['land-of-bondage'].map(c => c.instanceId)).toEqual(['ls1']);
    expect(result.zones['land-of-bondage'][0].zone).toBe('land-of-bondage');
    expect(result.zones['land-of-bondage'][0].isFlipped).toBe(false);
  });

  it('is a no-op (same state reference) when the deck is empty', () => {
    const source = makeCard({ instanceId: 'jep', cardName: 'Jephthah, the Gileadite [RR2]', zone: 'territory' });
    const state = makeState([source]);

    expect(gameReducer(state, act('jep', 0))).toBe(state);
  });

  it('all three Jephthah versions with the ability are registered', () => {
    for (const name of ['Jephthah (J)', 'Jephthah (Pa)', 'Jephthah, the Gileadite [RR2]']) {
      expect(getEffectiveAbilities({ cardName: name })).toEqual([{ type: 'discard_top_of_deck' }]);
    }
  });
});

describe('a Lost Soul discarded from the deck goes to the Land of Bondage', () => {
  const soul = (id: string) => makeCard({ instanceId: id, cardName: 'Lost Soul Romans 3:23', type: 'Lost Soul', zone: 'deck', isFlipped: true });
  const plain = (id: string) => makeCard({ instanceId: id, cardName: `Card ${id}`, zone: 'deck', isFlipped: true });

  it('MOVE_CARD deck → discard (the deck menu Discard)', () => {
    const state = makeState([soul('ls1'), plain('d1')]);
    const result = gameReducer(state, { type: 'MOVE_CARD', payload: { cardInstanceId: 'ls1', toZone: 'discard' } } as any);

    expect(result.zones.discard).toHaveLength(0);
    expect(result.zones['land-of-bondage'].map(c => c.instanceId)).toEqual(['ls1']);
    expect(result.zones['land-of-bondage'][0].zone).toBe('land-of-bondage');
    expect(result.zones['land-of-bondage'][0].isFlipped).toBe(false);
  });

  it('MOVE_CARD still discards a non-Lost-Soul from the deck', () => {
    const state = makeState([soul('ls1'), plain('d1')]);
    const result = gameReducer(state, { type: 'MOVE_CARD', payload: { cardInstanceId: 'd1', toZone: 'discard' } } as any);

    expect(result.zones.discard.map(c => c.instanceId)).toEqual(['d1']);
    expect(result.zones['land-of-bondage']).toHaveLength(0);
  });

  it('MOVE_CARDS_BATCH deck → discard splits Lost Souls from the rest', () => {
    const state = makeState([soul('ls1'), plain('d1'), soul('ls2')]);
    const result = gameReducer(state, {
      type: 'MOVE_CARDS_BATCH',
      payload: { cardInstanceIds: ['ls1', 'd1', 'ls2'], toZone: 'discard' },
    } as any);

    expect(result.zones.discard.map(c => c.instanceId)).toEqual(['d1']);
    expect(result.zones['land-of-bondage'].map(c => c.instanceId)).toEqual(['ls1', 'ls2']);
    expect(result.zones.deck).toHaveLength(0);
  });

  it('a Lost Soul from somewhere else (hand) still discards where it is sent', () => {
    const handSoul = makeCard({ instanceId: 'ls9', cardName: 'Lost Soul Romans 3:23', type: 'Lost Soul', zone: 'hand' });
    const state = makeState([handSoul]);
    const result = gameReducer(state, { type: 'MOVE_CARD', payload: { cardInstanceId: 'ls9', toZone: 'discard' } } as any);

    expect(result.zones.discard.map(c => c.instanceId)).toEqual(['ls9']);
  });
});

describe('EXECUTE_CARD_ABILITY — discard_self_and_draw (Four-Drachma Coin)', () => {
  const coin = (overrides: Partial<GameCard> = {}) => makeCard({
    instanceId: 'coin', cardName: 'Four-Drachma Coin (GoC)', type: 'Artifact', zone: 'territory', posX: 300, posY: 200,
    counters: [{ color: 'red', count: 1 }] as any, notes: 'note', ...overrides,
  });
  const deckCard = (n: number) => makeCard({ instanceId: `d${n}`, cardName: `Deck ${n}`, zone: 'deck', isFlipped: true });

  it('discards the coin and draws the top 4 cards of deck', () => {
    const state = makeState([coin(), ...[1, 2, 3, 4, 5].map(deckCard)]);

    const next = gameReducer(state, act('coin', 0));

    expect(next.zones.territory).toHaveLength(0);
    expect(next.zones.discard.map(c => c.instanceId)).toEqual(['coin']);
    const discarded = next.zones.discard[0];
    expect(discarded.zone).toBe('discard');
    expect(discarded.posX).toBeUndefined();
    expect(discarded.counters).toEqual([]);
    expect(discarded.notes).toBe('');
    expect(next.zones.hand.map(c => c.instanceId)).toEqual(['d1', 'd2', 'd3', 'd4']);
    expect(next.zones.hand.every(c => c.zone === 'hand' && !c.isFlipped)).toBe(true);
    expect(next.zones.deck.map(c => c.instanceId)).toEqual(['d5']);
  });

  it('is a single undo step back to the pre-ability state', () => {
    const state = makeState([coin(), ...[1, 2, 3, 4].map(deckCard)]);

    const next = gameReducer(state, act('coin', 0));

    expect(next.history).toHaveLength(1);
    expect(next.history[0].zones.territory.map(c => c.instanceId)).toEqual(['coin']);
    expect(next.history[0].zones.hand).toHaveLength(0);
  });

  it('auto-routes a drawn Lost Soul and draws a replacement', () => {
    const soul = makeCard({ instanceId: 'ls', cardName: 'Lost Soul Romans 3:23', type: 'Lost Soul', zone: 'deck', isFlipped: true });
    const state = makeState([coin(), deckCard(1), soul, deckCard(2), deckCard(3), deckCard(4)]);
    (state.options as any).autoRouteLostSouls = true;

    const next = gameReducer(state, act('coin', 0));

    expect(next.zones['land-of-bondage'].map(c => c.instanceId)).toEqual(['ls']);
    expect(next.zones.hand.map(c => c.instanceId)).toEqual(['d1', 'd2', 'd3', 'd4']);
  });

  it('still discards the coin when the deck holds fewer than 4', () => {
    const state = makeState([coin(), deckCard(1)]);

    const next = gameReducer(state, act('coin', 0));

    expect(next.zones.discard.map(c => c.instanceId)).toEqual(['coin']);
    expect(next.zones.hand.map(c => c.instanceId)).toEqual(['d1']);
  });

  it('does nothing from hand', () => {
    const state = makeState([coin({ zone: 'hand' }), deckCard(1)]);

    expect(gameReducer(state, act('coin', 0))).toBe(state);
  });

  it('both Four-Drachma Coin printings are registered', () => {
    for (const name of ['Four-Drachma Coin', 'Four-Drachma Coin (GoC)']) {
      expect(getEffectiveAbilities({ cardName: name })).toEqual([{ type: 'discard_self_and_draw', count: 4 }]);
    }
  });
});

describe('EXECUTE_CARD_ABILITY — draw_cards', () => {
  const draw = (cardName: string) => {
    const state = makeState([
      makeCard({ instanceId: 'src', cardName, zone: 'territory' }),
      ...[1, 2, 3].map(n => makeCard({ instanceId: `d${n}`, cardName: `Deck ${n}`, zone: 'deck', isFlipped: true })),
    ]);
    const i = getEffectiveAbilities({ cardName }).findIndex(a => a.type === 'draw_cards');
    return { state, next: gameReducer(state, act('src', i)) };
  };

  it('draws from the top of the deck in one undo step', () => {
    const { next } = draw('Heavy Taxes (Roots)'); // "… and you may draw 2"
    expect(next.zones.hand.map(c => c.instanceId)).toEqual(['d1', 'd2']);
    expect(next.history).toHaveLength(1);
    expect(next.history[0].zones.hand).toHaveLength(0);
  });

  it('"each player must draw 1" draws yours; "opponent must draw 1" and Draw X do nothing here', () => {
    expect(draw('Titus (EC)').next.zones.hand).toHaveLength(1);
    for (const name of ['Without Touching', 'Emperor Vitellius']) {
      const { state, next } = draw(name);
      expect(next).toBe(state);
    }
  });
});

describe('Concealed Riches (GoC)', () => {
  const riches = (overrides: Partial<GameCard> = {}) => makeCard({
    instanceId: 'riches', cardName: 'Concealed Riches (GoC)', type: 'Artifact', zone: 'territory', posX: 300, posY: 200, ...overrides,
  });
  const inZone = (id: string, zone: GameCard['zone'], overrides: Partial<GameCard> = {}) =>
    makeCard({ instanceId: id, cardName: `Card ${id}`, type: 'Hero', zone, isFlipped: zone === 'deck', ...overrides });
  const exchange = (handIds: string[], reserveIds: string[]) =>
    gameActions.exchangeHandWithReserve('riches', handIds, reserveIds);

  it('registers its two choices', () => {
    expect(getEffectiveAbilities({ cardName: 'Concealed Riches (GoC)' })).toEqual([
      { type: 'discard_self_shuffle_reserve' },
      { type: 'discard_self_exchange_hand_with_reserve' },
    ]);
  });

  it('shuffle: discards it and shuffles the whole Reserve into deck, face down', () => {
    const state = makeState([riches(), inZone('r1', 'reserve'), inZone('r2', 'reserve'), inZone('d1', 'deck')]);

    const next = gameReducer(state, act('riches', 0));

    expect(next.zones.territory).toHaveLength(0);
    expect(next.zones.discard.map(c => c.instanceId)).toEqual(['riches']);
    expect(next.zones.reserve).toHaveLength(0);
    expect(next.zones.deck.map(c => c.instanceId).sort()).toEqual(['d1', 'r1', 'r2']);
    expect(next.zones.deck.every(c => c.zone === 'deck' && c.isFlipped)).toBe(true);
    expect(next.deckShuffles).toBe(1);
    expect(next.history).toHaveLength(1);
  });

  it('shuffle: with an empty Reserve it still discards the card', () => {
    const state = makeState([riches(), inZone('d1', 'deck')]);

    const next = gameReducer(state, act('riches', 0));

    expect(next.zones.discard.map(c => c.instanceId)).toEqual(['riches']);
    expect(next.zones.deck.map(c => c.instanceId)).toEqual(['d1']);
  });

  it('exchange: the menu item itself moves nothing (the picker does)', () => {
    const state = makeState([riches(), inZone('h1', 'hand'), inZone('r1', 'reserve')]);

    expect(gameReducer(state, act('riches', 1))).toBe(state);
  });

  it('exchange: discards it and swaps the picked cards, in one undo step', () => {
    const state = makeState([
      riches(),
      inZone('h1', 'hand'), inZone('h2', 'hand'), inZone('h3', 'hand'),
      inZone('r1', 'reserve'), inZone('r2', 'reserve'),
      inZone('x1', 'discard'),
    ]);

    const next = gameReducer(state, exchange(['h1', 'h3'], ['r2', 'r1']));

    expect(next.zones.discard.map(c => c.instanceId)).toEqual(['x1', 'riches']);
    expect(next.zones.hand.map(c => c.instanceId)).toEqual(['h2', 'r2', 'r1']);
    expect(next.zones.hand.every(c => c.zone === 'hand' && !c.isFlipped)).toBe(true);
    expect(next.zones.reserve.map(c => c.instanceId)).toEqual(['h1', 'h3']);
    expect(next.zones.reserve.every(c => c.zone === 'reserve')).toBe(true);
    expect(next.history).toHaveLength(1);
    expect(next.history[0].zones.territory.map(c => c.instanceId)).toEqual(['riches']);
  });

  it('exchange: X counts the discard pile with this card in it', () => {
    // Empty discard pile: X = 1 (Concealed Riches itself).
    const base = [riches(), inZone('h1', 'hand'), inZone('h2', 'hand'), inZone('r1', 'reserve'), inZone('r2', 'reserve')];

    expect(gameReducer(makeState(base), exchange(['h1'], ['r1'])).zones.reserve.map(c => c.instanceId)).toEqual(['r2', 'h1']);
    const tooMany = makeState(base);
    expect(gameReducer(tooMany, exchange(['h1', 'h2'], ['r1', 'r2']))).toBe(tooMany);
  });

  it('exchange: refuses unequal picks, an empty pick, and cards from the wrong zone', () => {
    const state = makeState([
      riches(), inZone('h1', 'hand'), inZone('h2', 'hand'), inZone('r1', 'reserve'),
      inZone('x1', 'discard'), inZone('x2', 'discard'),
    ]);

    expect(gameReducer(state, exchange(['h1', 'h2'], ['r1']))).toBe(state);
    expect(gameReducer(state, exchange([], []))).toBe(state);
    expect(gameReducer(state, exchange(['r1'], ['h1']))).toBe(state);
  });

  it('exchange: a Lost Soul in hand cannot go to Reserve', () => {
    const state = makeState([
      riches(), inZone('ls', 'hand', { type: 'Lost Soul', cardName: 'Lost Soul Romans 3:23' }), inZone('r1', 'reserve'),
    ]);

    expect(gameReducer(state, exchange(['ls'], ['r1']))).toBe(state);
  });

  it('exchange: does nothing once the card has left play', () => {
    const state = makeState([riches({ zone: 'hand' }), inZone('h1', 'hand'), inZone('r1', 'reserve')]);

    expect(gameReducer(state, exchange(['h1'], ['r1']))).toBe(state);
  });
});

describe("KEEP_ONE_SHUFFLE_DRAW (Philip's Daughters)", () => {
  // Deck cards are distinct from hand cards so we can tell a redrawn card from
  // a card that never left the hand.
  function setup(handIds: string[], deckIds: string[]): GameState {
    return makeState([
      ...handIds.map(id => makeCard({ instanceId: id, cardName: 'Hand Card', zone: 'hand' })),
      ...deckIds.map(id => makeCard({ instanceId: id, cardName: 'Deck Card', zone: 'deck', isFlipped: true })),
    ]);
  }

  it('keeps the chosen card, shuffles the rest away, and redraws that many', () => {
    const state = setup(['keep', 'a', 'b', 'c'], ['d1', 'd2', 'd3', 'd4', 'd5']);

    const next = gameReducer(state, gameActions.keepOneShuffleDraw('keep'));

    // Kept card never moved.
    expect(next.zones.hand.some(c => c.instanceId === 'keep')).toBe(true);
    // Three shuffled out, three drawn back, so the hand size is unchanged.
    // The three CAN come back — they were shuffled in before the draw — so the
    // invariant is the count, not which ids ended up where.
    expect(next.zones.hand).toHaveLength(4);
    // Deck: started 5, gained 3, lost 3 to the draw.
    expect(next.zones.deck).toHaveLength(5);
    // Nothing leaked into another zone.
    expect(next.zones.hand.length + next.zones.deck.length).toBe(9);
  });

  it('leaves every card in the deck face-down and zoned to the deck', () => {
    // Which specific ids land in the deck is up to the shuffle, so assert the
    // property that must hold for all of them rather than for one card.
    const state = setup(['keep', 'a', 'b'], ['d1', 'd2', 'd3', 'd4']);

    const next = gameReducer(state, gameActions.keepOneShuffleDraw('keep'));

    expect(next.zones.deck.length).toBeGreaterThan(0);
    for (const c of next.zones.deck) {
      expect(c.zone).toBe('deck');
      expect(c.isFlipped).toBe(true);
    }
    // And drawn cards are face-up in hand.
    for (const c of next.zones.hand) expect(c.isFlipped).toBe(false);
  });

  it('draws as many as it can when the deck is short', () => {
    const state = setup(['keep', 'a', 'b', 'c'], ['d1']);

    const next = gameReducer(state, gameActions.keepOneShuffleDraw('keep'));

    // 3 shuffled in + 1 already there = 4 available, all 3 draws succeed.
    expect(next.zones.hand).toHaveLength(4);
    expect(next.zones.deck).toHaveLength(1);
  });

  it('is a no-op when only the kept card is in hand', () => {
    const state = setup(['keep'], ['d1', 'd2']);

    const next = gameReducer(state, gameActions.keepOneShuffleDraw('keep'));

    expect(next.zones.hand.map(c => c.instanceId)).toEqual(['keep']);
    expect(next.zones.deck).toHaveLength(2);
  });

  it('refuses (same state reference) when the kept card is not in hand', () => {
    const state = setup(['a', 'b'], ['d1']);

    expect(gameReducer(state, gameActions.keepOneShuffleDraw('not-in-hand'))).toBe(state);
  });

  it('ignores an empty keep id rather than shuffling the whole hand away', () => {
    const state = setup(['a', 'b'], ['d1']);

    expect(gameReducer(state, gameActions.keepOneShuffleDraw(''))).toBe(state);
  });

  it('shuffles the rest but draws nothing when the draw is prevented', () => {
    const state = setup(['keep', 'a', 'b', 'c'], ['d1', 'd2']);

    const next = gameReducer(state, gameActions.keepOneShuffleDraw('keep', false));

    expect(next.zones.hand.map(c => c.instanceId)).toEqual(['keep']);
    // Three shuffled in, none drawn back out.
    expect(next.zones.deck).toHaveLength(5);
    for (const c of next.zones.deck) expect(c.isFlipped).toBe(true);
  });

  it("Philip's Daughters is registered with the keep-one variant", () => {
    // Two menu items: the printed effect, and the same shuffle with the draw
    // half prevented.
    expect(getEffectiveAbilities({ cardName: 'Philip’s Daughters [RR2]' }))
      .toEqual([
        { type: 'all_players_keep_one_shuffle_draw' },
        { type: 'all_players_keep_one_shuffle_draw', skipDraw: true },
      ]);
  });
});

describe('three_nails_reset source zone', () => {
  const act = (cardInstanceId: string, abilityIndex: number): GameAction =>
    gameActions.executeCardAbility(cardInstanceId, abilityIndex);

  it('banishes an Artifact reset card out of territory', () => {
    const source = makeCard({ instanceId: 'nails', cardName: 'Three Nails (GoC)', zone: 'territory' });
    const inHand = makeCard({ instanceId: 'h1', cardName: 'Hand Card', zone: 'hand' });
    const state = makeState([source, inHand, ...Array.from({ length: 10 }, (_, i) =>
      makeCard({ instanceId: `d${i}`, cardName: 'Deck Card', zone: 'deck', isFlipped: true }))]);

    const next = gameReducer(state, act('nails', 0));

    expect(next.zones.banish.map(c => c.instanceId)).toEqual(['nails']);
    expect(next.zones.territory).toHaveLength(0);
  });

  it('banishes a battle-zone reset card out of battle, leaving no copy behind', () => {
    // A New Beginning [RR2] is a Good Enhancement played into battle. Filtering
    // only territory used to leave the real card in battle while banishing a copy.
    const source = makeCard({ instanceId: 'anb', cardName: 'A New Beginning [RR2]', zone: 'battle' });
    const state = makeState([source, ...Array.from({ length: 10 }, (_, i) =>
      makeCard({ instanceId: `d${i}`, cardName: 'Deck Card', zone: 'deck', isFlipped: true }))]);

    const next = gameReducer(state, act('anb', 0));

    expect(next.zones.battle).toHaveLength(0);
    expect(next.zones.banish.map(c => c.instanceId)).toEqual(['anb']);
    // Exactly one copy of the card exists across every zone.
    const all = Object.values(next.zones).flat().filter(c => c.instanceId === 'anb');
    expect(all).toHaveLength(1);
  });

  it('shuffles the cards in battle back into the deck along with everything else', () => {
    // The reported bug: the reset shuffled hand, territory and Land of Bondage
    // but left every card in battle where it was.
    const source = makeCard({ instanceId: 'nails', cardName: 'Three Nails (GoC)', zone: 'territory' });
    const hero = makeCard({ instanceId: 'hero', cardName: 'Battle Hero', type: 'Hero', zone: 'battle' });
    const weapon = makeCard({ instanceId: 'sword', cardName: 'Battle Weapon', type: 'GE', zone: 'battle', equippedTo: 'hero' });
    const token = makeCard({ instanceId: 'tok', cardName: 'Soldier Token', zone: 'battle', isToken: true });
    const saved = makeCard({ instanceId: 'lor', cardName: 'Rescued Soul', type: 'LS', zone: 'land-of-redemption' });
    const state = makeState([source, hero, weapon, token, saved]);

    const next = gameReducer(state, act('nails', 0));

    expect(next.zones.battle).toHaveLength(0);
    const all = Object.values(next.zones).flat();
    // Hero and weapon are back in the library (deck or the fresh 8-card hand).
    for (const id of ['hero', 'sword']) {
      const card = all.find(c => c.instanceId === id);
      expect(['deck', 'hand']).toContain(card?.zone);
      expect(card?.equippedTo).toBeUndefined();
    }
    // Tokens are removed, never shuffled in.
    expect(all.some(c => c.instanceId === 'tok')).toBe(false);
    // Land of Redemption stays put.
    expect(next.zones['land-of-redemption'].map(c => c.instanceId)).toEqual(['lor']);
  });

  it('all reset printings are registered; only A New Beginning begins a new turn', () => {
    expect(getEffectiveAbilities({ cardName: 'Three Nails (GoC)' })).toContainEqual({ type: 'three_nails_reset' });
    for (const name of ['A New Beginning', 'A New Beginning (FoM)', 'A New Beginning [RR2]']) {
      expect(getEffectiveAbilities({ cardName: name })).toContainEqual({ type: 'three_nails_reset', beginNewTurn: true });
    }
  });

  it('A New Beginning returns the same turn to the Draw Phase', () => {
    const source = makeCard({ instanceId: 'anb', cardName: 'A New Beginning [RR2]', type: 'GE', zone: 'battle' });
    const state = { ...makeState([source]), phase: 'battle', turn: 4 } as GameState;

    const next = gameReducer(state, act('anb', 0));

    expect(next.phase).toBe('draw');
    expect(next.turn).toBe(4);
  });

  it('Three Nails leaves the phase alone (its text has no "begin a new turn")', () => {
    const source = makeCard({ instanceId: 'nails', cardName: 'Three Nails (GoC)', zone: 'territory' });
    const state = { ...makeState([source]), phase: 'battle' } as GameState;

    const next = gameReducer(state, act('nails', 0));

    expect(next.phase).toBe('battle');
  });
});

describe('band_heroes_from_deck — Creation of the World', () => {
  const act = (cardInstanceId: string, abilityIndex: number): GameAction =>
    gameActions.executeCardAbility(cardInstanceId, abilityIndex);

  const genesisHero = (id: string, reference = 'Genesis 2:7') =>
    makeCard({ instanceId: id, cardName: `Hero ${id}`, type: 'Hero', reference, zone: 'deck', isFlipped: true });

  it('bands every Genesis Hero out of the deck (goldfish has no battle zone, so: Territory)', () => {
    const source = makeCard({ instanceId: 'cotw', cardName: 'Creation of the World', type: 'GE', zone: 'territory' });
    const state = makeState([
      source,
      genesisHero('adam', 'Genesis 2:7'),
      genesisHero('eve', 'Genesis 3:20'),
      makeCard({ instanceId: 'david', cardName: 'David', type: 'Hero', reference: 'I Samuel 17:50', zone: 'deck' }),
      makeCard({ instanceId: 'ge', cardName: 'Some Enhancement', type: 'GE', reference: 'Genesis 1:1', zone: 'deck' }),
    ]);

    const next = gameReducer(state, act('cotw', 0));

    expect(next.zones.territory.map(c => c.instanceId).sort()).toEqual(['adam', 'cotw', 'eve']);
    // Non-Genesis Hero and the Genesis non-Hero both stay put.
    expect(next.zones.deck.map(c => c.instanceId).sort()).toEqual(['david', 'ge']);
  });

  it('turns the banded Heroes face up and lays them out in a wrapped row', () => {
    const source = makeCard({ instanceId: 'cotw', cardName: 'Creation of the World', type: 'GE', zone: 'territory' });
    const heroes = Array.from({ length: 10 }, (_, i) => genesisHero(`h${i}`));
    const next = gameReducer(makeState([source, ...heroes]), act('cotw', 0));

    const banded = next.zones.territory.filter(c => c.instanceId !== 'cotw');
    expect(banded).toHaveLength(10);
    expect(banded.every(c => c.isFlipped === false)).toBe(true);
    // 8 per row: the 9th wraps back to the first column on a new row.
    expect(banded[0].posX).toBe(banded[8].posX);
    expect(banded[8].posY).toBeGreaterThan(banded[0].posY!);
    // No two Heroes share a slot.
    const slots = new Set(banded.map(c => `${c.posX},${c.posY}`));
    expect(slots.size).toBe(10);
  });

  it('leaves state untouched when the deck holds no Genesis Heroes', () => {
    const source = makeCard({ instanceId: 'cotw', cardName: 'Creation of the World', type: 'GE', zone: 'territory' });
    const state = makeState([
      source,
      makeCard({ instanceId: 'david', cardName: 'David', type: 'Hero', reference: 'I Samuel 17:50', zone: 'deck' }),
    ]);

    expect(gameReducer(state, act('cotw', 0))).toBe(state);
  });

  it('only the Patriarchs printing is registered — the Roots card is a different effect', () => {
    expect(getEffectiveAbilities({ cardName: 'Creation of the World' }))
      .toEqual([{ type: 'band_heroes_from_deck', referenceBook: 'Genesis' }]);
    // Roots gets its own text's deck and Reserve search, never the band.
    expect(getEffectiveAbilities({ cardName: 'Creation of the World (Roots)' }).map(a => a.type)).toEqual(['search_deck', 'search_reserve']);
  });
});

describe('EXECUTE_CARD_ABILITY — set_rotation (Two/Three Liner)', () => {
  const makeLiner = (overrides: Partial<GameCard> = {}) => makeCard({
    cardName: 'Lost Souls (Two Liner)',
    type: 'Lost Soul',
    alignment: 'Neutral',
    identifier: '',
    zone: 'land-of-bondage',
    ...overrides,
  });

  it('Turn Sideways (index 0) sets isRotated in the Land of Bondage', () => {
    const state = makeState([makeLiner()]);
    const next = gameReducer(state, act('source-1', 0));
    expect(next.zones['land-of-bondage'][0].isRotated).toBe(true);
  });

  it('Turn Upright (index 1) clears isRotated', () => {
    const state = makeState([makeLiner({ isRotated: true })]);
    const next = gameReducer(state, act('source-1', 1));
    expect(next.zones['land-of-bondage'][0].isRotated).toBe(false);
  });

  it('re-firing the current state is a no-op (same state reference)', () => {
    const state = makeState([makeLiner()]);
    // Turn Upright while already upright.
    expect(gameReducer(state, act('source-1', 1))).toBe(state);
  });

  it('does nothing outside the Land of Bondage', () => {
    const state = makeState([makeLiner({ zone: 'territory' })]);
    expect(gameReducer(state, act('source-1', 0))).toBe(state);
  });

  it('clears the marker when the soul leaves the Land of Bondage', () => {
    const state = makeState([makeLiner({ isRotated: true })]);
    const next = gameReducer(state, {
      id: 'm',
      type: 'MOVE_CARD',
      playerId: 'player1',
      timestamp: 0,
      payload: { cardInstanceId: 'source-1', toZone: 'land-of-redemption' },
    } as GameAction);
    expect(next.zones['land-of-redemption'][0].isRotated).toBeUndefined();
  });
});

describe('toggle_top_deck_reveal — The Foretelling Angel (PC)', () => {
  it('toggles the topDeckRevealed flag on and back off', () => {
    const source = makeCard({ zone: 'territory', cardName: 'The Foretelling Angel (PC)', type: 'Hero' });
    const state = makeState([source]);
    expect(state.topDeckRevealed).toBeUndefined();

    const on = gameReducer(state, act('source-1', 0));
    expect(on.topDeckRevealed).toBe(true);

    const off = gameReducer(on, act('source-1', 0));
    expect(off.topDeckRevealed).toBe(false);
  });

  it('does not touch any zone contents', () => {
    const source = makeCard({ zone: 'territory', cardName: 'The Foretelling Angel (PC)', type: 'Hero' });
    const top = makeCard({ instanceId: 'deck-top', cardName: 'Daniel (Pr)', type: 'Hero', zone: 'deck' });
    const state = makeState([source, top]);

    const next = gameReducer(state, act('source-1', 0));

    expect(next.zones.deck.map(c => c.instanceId)).toEqual(['deck-top']);
    expect(next.zones.territory.map(c => c.instanceId)).toEqual(['source-1']);
  });

  it('is blocked outside the in-play zones (hand)', () => {
    const source = makeCard({ zone: 'hand', cardName: 'The Foretelling Angel (PC)', type: 'Hero' });
    const state = makeState([source]);

    expect(gameReducer(state, act('source-1', 0))).toBe(state);
  });

  it('undo restores the previous flag', () => {
    const source = makeCard({ zone: 'territory', cardName: 'The Foretelling Angel (PC)', type: 'Hero' });
    const state = makeState([source]);

    const on = gameReducer(state, act('source-1', 0));
    expect(on.topDeckRevealed).toBe(true);

    const undone = gameReducer(on, {
      id: 'u',
      type: 'MOVE_CARD',
      playerId: 'player1',
      timestamp: 0,
      payload: { value: '__UNDO__' },
    });
    expect(undone.topDeckRevealed).toBeUndefined();
  });
});
