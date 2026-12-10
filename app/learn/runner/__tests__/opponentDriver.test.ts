import { describe, expect, it } from 'vitest';
import { battleSideOf } from '@/app/play/lib/battleMath';
import {
  BATTLE_CHARACTER_SPOT,
  BATTLE_ENHANCEMENT_SPOT,
  TERRITORY_SPOT,
  runOpponentAction,
  runRepairs,
  type DriverAction,
  type LessonReducers,
} from '../opponentDriver';

type Call = [reducer: keyof LessonReducers, ...args: unknown[]];

/** Reducers that record every call. `reject` names a reducer the server refuses. */
function recorder(reject?: keyof LessonReducers) {
  const calls: Call[] = [];
  const make = (name: keyof LessonReducers) => async (...args: unknown[]) => {
    calls.push([name, ...args]);
    if (name === reject) throw new Error(`${name} was refused`);
  };
  const reducers: LessonReducers = {
    moveCard: make('moveCard'),
    enterBattle: make('enterBattle'),
    resolveBattle: make('resolveBattle'),
    endBattle: make('endBattle'),
    surrenderSoul: make('surrenderSoul'),
    setPhase: make('setPhase'),
    endTurn: make('endTurn'),
    moveCardToTopOfDeck: make('moveCardToTopOfDeck'),
    moveCardToBottomOfDeck: make('moveCardToBottomOfDeck'),
    setNote: make('setNote'),
    flipCard: make('flipCard'),
    attachCard: make('attachCard'),
    spawnLostSoul: make('spawnLostSoul'),
    requestPriority: make('requestPriority'),
    passInitiative: make('passInitiative'),
    approveRequest: make('approveRequest'),
    completeRequest: make('completeRequest'),
  };
  return { calls, reducers };
}

async function callsFor(action: DriverAction): Promise<Call[]> {
  const { calls, reducers } = recorder();
  expect(await runOpponentAction(action, reducers)).toEqual({ status: 'done' });
  return calls;
}

/** Which seat a card fights for when its owner (seat 1) puts it at posX. */
function sideAt(posX: unknown, cardRelW: number) {
  return battleSideOf({
    ownerSeat: '1', dbX: parseFloat(String(posX)), cardRelW,
    strength: '', toughness: '', brigade: '', cardType: '', specialAbility: '', isFlipped: false, cardName: '',
  });
}

describe('opponent driver: one action, the reducer calls it becomes', () => {
  it('plays a card to territory with a position, keeping it with its seat', async () => {
    expect(await callsFor({ type: 'playToTerritory', cardId: '7', seat: 1 })).toEqual([
      ['moveCard', '7', 'territory', String(TERRITORY_SPOT.x), String(TERRITORY_SPOT.y), 1],
    ]);
    expect(await callsFor({ type: 'playToTerritory', cardId: '7', seat: 1, at: { x: 0.2, y: 0.6 } })).toEqual([
      ['moveCard', '7', 'territory', '0.2', '0.6', 1],
    ]);
  });

  it('attacks and blocks through enterBattle', async () => {
    const spot = [String(BATTLE_CHARACTER_SPOT.x), String(BATTLE_CHARACTER_SPOT.y)];
    expect(await callsFor({ type: 'attack', cardId: '7' })).toEqual([['enterBattle', '7', ...spot]]);
    expect(await callsFor({ type: 'block', cardId: '8' })).toEqual([['enterBattle', '8', ...spot]]);
  });

  it('plays an enhancement into battle beside the character, not on top of it', async () => {
    const [call] = await callsFor({ type: 'playEnhancement', cardId: '9', seat: 1 });
    expect(call).toEqual(['moveCard', '9', 'battle', String(BATTLE_ENHANCEMENT_SPOT.x), String(BATTLE_ENHANCEMENT_SPOT.y), 1]);
    expect(BATTLE_ENHANCEMENT_SPOT.x).not.toBe(BATTLE_CHARACTER_SPOT.x);
  });

  it('discards to the pile with no position', async () => {
    expect(await callsFor({ type: 'discard', cardId: '7', seat: 1 })).toEqual([['moveCard', '7', 'discard', '', '', 1]]);
  });

  it('slides a card to another spot in its territory', async () => {
    expect(await callsFor({ type: 'arrange', cardId: '4', seat: 0, at: { x: 0.03, y: 0.38 } })).toEqual([
      ['moveCard', '4', 'territory', '0.03', '0.38', 0],
    ]);
  });

  it('moves a card for an ability: a position in territory and in battle, none in a pile or a hand', async () => {
    expect(await callsFor({ type: 'moveCard', cardId: '7', toZone: 'territory', toSeat: 0, at: { x: 0.2, y: 0.6 } })).toEqual([
      ['moveCard', '7', 'territory', '0.2', '0.6', 0],
    ]);
    expect(await callsFor({ type: 'moveCard', cardId: '7', toZone: 'territory', toSeat: 0 })).toEqual([
      ['moveCard', '7', 'territory', String(TERRITORY_SPOT.x), String(TERRITORY_SPOT.y), 0],
    ]);
    expect(await callsFor({ type: 'moveCard', cardId: '7', toZone: 'hand', toSeat: 1, at: { x: 0.2, y: 0.6 } })).toEqual([
      ['moveCard', '7', 'hand', '', '', 1],
    ]);
    expect(await callsFor({ type: 'moveCard', cardId: '7', toZone: 'discard', toSeat: 1 })).toEqual([
      ['moveCard', '7', 'discard', '', '', 1],
    ]);
    // Into battle the card stays its owner's (no seat is named), on its owner's half.
    expect(await callsFor({ type: 'moveCard', cardId: '7', toZone: 'battle', toSeat: null, at: { x: 0.2, y: 0.05 } })).toEqual([
      ['moveCard', '7', 'battle', '0.5', '0.05', null],
    ]);
  });

  it('writes a note on a card, and clears it', async () => {
    expect(await callsFor({ type: 'setNote', cardId: '7', text: 'Negated' })).toEqual([['setNote', '7', 'Negated']]);
    expect(await callsFor({ type: 'setNote', cardId: '7', text: '' })).toEqual([['setNote', '7', '']]);
  });

  it('turns a card over with the one flip call', async () => {
    expect(await callsFor({ type: 'flip', cardId: '7', faceDown: false })).toEqual([['flipCard', '7']]);
  });

  it('puts a weapon on a warrior: the weapon first, then the warrior', async () => {
    expect(await callsFor({ type: 'equip', weaponId: '9', warriorId: '7' })).toEqual([['attachCard', '9', '7']]);
  });

  it('claims a won battle, and concedes a lost one as attacker or as defender', async () => {
    expect(await callsFor({ type: 'claimBattle' })).toEqual([['resolveBattle']]);
    expect(await callsFor({ type: 'concedeBattle', as: 'attacker' })).toEqual([['endBattle']]);
    expect(await callsFor({ type: 'concedeBattle', as: 'defender' })).toEqual([['resolveBattle']]);
  });

  it('chooses a soul, sets the phase and ends the turn', async () => {
    expect(await callsFor({ type: 'chooseSoul', cardId: '3' })).toEqual([['surrenderSoul', '3']]);
    expect(await callsFor({ type: 'setPhase', phase: 'battle' })).toEqual([['setPhase', 'battle']]);
    expect(await callsFor({ type: 'endTurn' })).toEqual([['endTurn']]);
  });

  it('makes Lost Soul tokens one at a time, each in the seat named', async () => {
    expect(await callsFor({ type: 'soulTokens', seat: 1, count: 3 })).toEqual([['spawnLostSoul', 1], ['spawnLostSoul', 1], ['spawnLostSoul', 1]]);
    expect(await callsFor({ type: 'soulTokens', seat: 0, count: 1 })).toEqual([['spawnLostSoul', 0]]);
  });

  it('asks for priority as a seat, grants a request, and closes its own granted one', async () => {
    expect(await callsFor({ type: 'requestPriority', seat: 1 })).toEqual([['requestPriority', 1]]);
    expect(await callsFor({ type: 'grantPriority', requestId: '42' })).toEqual([['approveRequest', '42']]);
    expect(await callsFor({ type: 'closePriority', requestId: '43' })).toEqual([['completeRequest', '43']]);
  });
});

describe('opponent driver: a card entering battle lands on its owner\'s half', () => {
  const entering: DriverAction[] = [
    { type: 'attack', cardId: '7' },
    { type: 'block', cardId: '7' },
    { type: 'playEnhancement', cardId: '7', seat: 1 },
    // A position on the wrong half is moved across, not trusted.
    { type: 'attack', cardId: '7', at: { x: 0.1, y: 0.05 } },
    { type: 'playEnhancement', cardId: '7', seat: 1, at: { x: 0.3, y: 0.05 } },
  ];

  it.each(entering)('$type at $at', async (action) => {
    const [call] = await callsFor(action);
    const posX = call[0] === 'enterBattle' ? call[2] : call[3];
    expect(posX).not.toBe('');
    // Whatever the card's width on screen, including a layout not yet measured.
    for (const cardRelW of [0, 0.065, 0.2]) expect(sideAt(posX, cardRelW)).toBe('1');
  });
});

describe('opponent driver: a refused call', () => {
  it('comes back as a typed failure instead of throwing', async () => {
    const { reducers } = recorder('enterBattle');
    expect(await runOpponentAction({ type: 'attack', cardId: '7' }, reducers)).toEqual({
      status: 'rejected',
      failure: { action: 'attack', reducer: 'enterBattle', message: 'enterBattle was refused' },
    });
  });
});

describe('repairs', () => {
  it('returns a card with a position in free-form zones and none in piles', async () => {
    const { calls, reducers } = recorder();
    await runRepairs(
      [
        { type: 'returnCard', cardId: '1', toZone: 'hand', toSeat: 0, at: null },
        { type: 'returnCard', cardId: '2', toZone: 'territory', toSeat: 0, at: { x: 0.2, y: 0.4 } },
        { type: 'returnCard', cardId: '3', toZone: 'territory', toSeat: 1, at: null },
        { type: 'returnCard', cardId: '4', toZone: 'battle', toSeat: 0, at: { x: 0.1, y: 0.05 } },
        { type: 'toTopOfDeck', cardId: '5' },
      ],
      reducers,
    );
    expect(calls).toEqual([
      ['moveCard', '1', 'hand', '', '', 0],
      ['moveCard', '2', 'territory', '0.2', '0.4', 0],
      ['moveCard', '3', 'territory', String(TERRITORY_SPOT.x), String(TERRITORY_SPOT.y), 1],
      ['moveCard', '4', 'battle', '0.5', '0.05', 0],
      ['moveCardToTopOfDeck', '5'],
    ]);
  });

  it('waits for each call before sending the next', async () => {
    const log: string[] = [];
    let release: () => void = () => {};
    const { reducers } = recorder();
    reducers.moveCardToTopOfDeck = (cardId) => {
      log.push(`sent ${cardId}`);
      if (cardId !== 'a') return Promise.resolve();
      return new Promise<void>((resolve) => {
        release = () => { log.push('a applied'); resolve(); };
      });
    };

    const running = runRepairs([{ type: 'toTopOfDeck', cardId: 'a' }, { type: 'toTopOfDeck', cardId: 'b' }], reducers);
    await Promise.resolve();
    expect(log).toEqual(['sent a']);
    release();
    expect(await running).toEqual({ status: 'done' });
    expect(log).toEqual(['sent a', 'a applied', 'sent b']);
  });

  it('stops at the first refused call', async () => {
    const { calls, reducers } = recorder('moveCard');
    const result = await runRepairs(
      [
        { type: 'returnCard', cardId: '1', toZone: 'hand', toSeat: 0, at: null },
        { type: 'toTopOfDeck', cardId: '2' },
      ],
      reducers,
    );
    expect(result).toEqual({
      status: 'rejected',
      failure: { action: 'returnCard', reducer: 'moveCard', message: 'moveCard was refused' },
    });
    expect(calls).toHaveLength(1);
  });
});
