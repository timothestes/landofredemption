import { describe, it, expect } from 'vitest';
import {
  TAKE_BACK_MS,
  isTerritoryClassEnhancement,
  playedTerritoryClassEnhancement,
  type LoggedAction,
} from '../territoryClassPlayed';

const ME = 7;
const THEM = 9;

/** The test's own card list: only "Make Bricks" is a territory class Enhancement. */
const isTce = (name: string) => name === 'Make Bricks';

interface Opts {
  phase?: string;
  /** Seconds since the start of the turn. */
  at?: number;
}

function logged(playerId: number, actionType: string, payload: object, opts: Opts = {}): LoggedAction {
  return {
    playerId: BigInt(playerId),
    actionType,
    payload: JSON.stringify(payload),
    phase: opts.phase ?? 'preparation',
    timestamp: { microsSinceUnixEpoch: BigInt(Math.round((opts.at ?? 0) * 1_000_000)) },
  };
}

/** One card moved by itself: a drop on a card (attach) or on another player's side. */
function move(playerId: number, name: string, from: string, to: string, opts?: Opts): LoggedAction {
  return logged(playerId, 'MOVE_CARD', { cardInstanceId: '31', from, to, cardName: name, cardImgFile: `${name}.jpg` }, opts);
}

/** A drag of the player's own cards, which the table logs as a batch even for one card. */
function batch(playerId: number, names: string[], from: string, to: string, opts?: Opts): LoggedAction {
  return logged(
    playerId,
    'MOVE_CARDS_BATCH',
    { count: names.length, toZone: to, cards: names.map((name) => ({ name, img: `${name}.jpg`, from })) },
    opts,
  );
}

const endTurn = (playerId: number) => logged(playerId, 'END_TURN', { newTurn: '2' }, { phase: 'draw' });

const played = (actions: LoggedAction[], playerId = ME) =>
  playedTerritoryClassEnhancement(actions, BigInt(playerId), isTce);

describe('playedTerritoryClassEnhancement', () => {
  it('is off when nothing was played', () => {
    expect(played([])).toBe(false);
    expect(played([batch(ME, ['Abel'], 'hand', 'territory')])).toBe(false);
  });

  it('turns on when the player drags one from hand to Territory', () => {
    expect(played([batch(ME, ['Make Bricks'], 'hand', 'territory')])).toBe(true);
  });

  it('turns on when the player drops one from hand onto a card in Territory', () => {
    expect(played([move(ME, 'Make Bricks', 'hand', 'territory')])).toBe(true);
  });

  it('finds it among other cards dragged together', () => {
    expect(played([batch(ME, ['Abel', 'Make Bricks'], 'hand', 'territory')])).toBe(true);
  });

  it('counts a play in the Discard Phase', () => {
    expect(played([batch(ME, ['Make Bricks'], 'hand', 'territory', { phase: 'discard' })])).toBe(true);
  });

  it('counts a play made before the player stepped on from the Draw Phase', () => {
    expect(played([batch(ME, ['Make Bricks'], 'hand', 'territory', { phase: 'draw' })])).toBe(true);
  });

  it('is only about this player', () => {
    const actions = [batch(THEM, ['Make Bricks'], 'hand', 'territory')];
    expect(played(actions, ME)).toBe(false);
    expect(played(actions, THEM)).toBe(true);
  });

  it('forgets a play once the turn has ended', () => {
    expect(played([batch(ME, ['Make Bricks'], 'hand', 'territory'), endTurn(ME)])).toBe(false);
  });

  it('counts a play made since the turn began', () => {
    expect(played([endTurn(THEM), batch(ME, ['Make Bricks'], 'hand', 'territory')])).toBe(true);
  });

  it('forgets what the player put down in the pre-game, before the first turn', () => {
    expect(played([batch(ME, ['Make Bricks'], 'hand', 'territory'), logged(ME, 'GAME_STARTED', {})])).toBe(false);
    expect(played([logged(ME, 'GAME_STARTED', {}), batch(ME, ['Make Bricks'], 'hand', 'territory')])).toBe(true);
  });

  it("forgets what the player put down during the other player's turn", () => {
    // Both turns of a round carry the same turn number, so the turn is read
    // from the last END_TURN and not from that number.
    expect(played([batch(ME, ['Make Bricks'], 'hand', 'territory'), endTurn(THEM)])).toBe(false);
  });

  it('only counts a card that came from hand', () => {
    expect(played([batch(ME, ['Make Bricks'], 'reserve', 'territory')])).toBe(false);
    expect(played([batch(ME, ['Make Bricks'], 'discard', 'territory')])).toBe(false);
  });

  describe('in battle', () => {
    it('does not count one played into the battle', () => {
      expect(played([batch(ME, ['Make Bricks'], 'hand', 'battle', { phase: 'battle' })])).toBe(false);
      expect(played([move(ME, 'Make Bricks', 'hand', 'battle', { phase: 'battle' })])).toBe(false);
    });

    it('does not count one put down in Territory during the Battle Phase', () => {
      expect(played([batch(ME, ['Make Bricks'], 'hand', 'territory', { phase: 'battle' })])).toBe(false);
    });

    it('still shows the one played earlier, in the Preparation Phase', () => {
      expect(
        played([
          batch(ME, ['Make Bricks'], 'hand', 'territory', { at: 10 }),
          batch(ME, ['Make Bricks'], 'hand', 'battle', { phase: 'battle', at: 60 }),
        ]),
      ).toBe(true);
    });
  });

  describe('a change of mind', () => {
    it('turns off when the card goes back to hand within the window', () => {
      expect(
        played([
          batch(ME, ['Make Bricks'], 'hand', 'territory', { at: 10 }),
          batch(ME, ['Make Bricks'], 'territory', 'hand', { at: 10 + TAKE_BACK_MS / 1000 }),
        ]),
      ).toBe(false);
    });

    it('stays on when the card goes back to hand later than that', () => {
      expect(
        played([
          batch(ME, ['Make Bricks'], 'hand', 'territory', { at: 10 }),
          batch(ME, ['Make Bricks'], 'territory', 'hand', { at: 10 + TAKE_BACK_MS / 1000 + 0.5 }),
        ]),
      ).toBe(true);
    });

    it('stays on when the phase changed before the card went back', () => {
      expect(
        played([
          batch(ME, ['Make Bricks'], 'hand', 'territory', { at: 10 }),
          batch(ME, ['Make Bricks'], 'territory', 'hand', { phase: 'discard', at: 12 }),
        ]),
      ).toBe(true);
    });

    it('stays on when the card went to Discard', () => {
      expect(
        played([
          batch(ME, ['Make Bricks'], 'hand', 'territory', { at: 10 }),
          batch(ME, ['Make Bricks'], 'territory', 'discard', { at: 11 }),
        ]),
      ).toBe(true);
    });

    it('stays on when a different card went back to hand', () => {
      expect(
        played([
          batch(ME, ['Make Bricks'], 'hand', 'territory', { at: 10 }),
          batch(ME, ['Abel'], 'territory', 'hand', { at: 11 }),
        ]),
      ).toBe(true);
    });

    it('takes back one play, not every play of that card', () => {
      expect(
        played([
          batch(ME, ['Make Bricks'], 'hand', 'territory', { at: 10 }),
          batch(ME, ['Make Bricks'], 'hand', 'territory', { at: 40 }),
          batch(ME, ['Make Bricks'], 'territory', 'hand', { at: 42 }),
        ]),
      ).toBe(true);
    });

    it('turns on again when the card is put down again', () => {
      expect(
        played([
          batch(ME, ['Make Bricks'], 'hand', 'territory', { at: 10 }),
          batch(ME, ['Make Bricks'], 'territory', 'hand', { at: 12 }),
          batch(ME, ['Make Bricks'], 'hand', 'territory', { at: 20 }),
        ]),
      ).toBe(true);
    });

    it('works for a card that was dropped onto another card', () => {
      expect(
        played([
          move(ME, 'Make Bricks', 'hand', 'territory', { at: 10 }),
          batch(ME, ['Make Bricks'], 'territory', 'hand', { at: 12 }),
        ]),
      ).toBe(false);
    });
  });

  it('ignores log entries it cannot read', () => {
    const broken: LoggedAction = { ...batch(ME, ['Make Bricks'], 'hand', 'territory'), payload: 'not json' };
    expect(played([broken])).toBe(false);
    expect(played([logged(ME, 'MOVE_CARDS_BATCH', { toZone: 'territory' })])).toBe(false);
    expect(played([logged(ME, 'SHUFFLE', {})])).toBe(false);
  });
});

describe('isTerritoryClassEnhancement', () => {
  it('is true for an Enhancement with the Territory class', () => {
    expect(isTerritoryClassEnhancement('GE', 'Territory')).toBe(true);
    expect(isTerritoryClassEnhancement('EE', 'Territory, Star')).toBe(true);
    expect(isTerritoryClassEnhancement('GE/EE', 'Cloud, Territory')).toBe(true);
    // A Forge card spells its type out and joins its classes with a slash.
    expect(isTerritoryClassEnhancement('Good Enhancement', 'Territory/Star')).toBe(true);
  });

  it('is false for an Enhancement without it', () => {
    expect(isTerritoryClassEnhancement('GE', '')).toBe(false);
    expect(isTerritoryClassEnhancement('GE', 'Weapon')).toBe(false);
    expect(isTerritoryClassEnhancement('GE', undefined)).toBe(false);
  });

  it('is false for a territory class character', () => {
    expect(isTerritoryClassEnhancement('Hero', 'Territory')).toBe(false);
    expect(isTerritoryClassEnhancement('Evil Character', 'Territory, Warrior')).toBe(false);
  });

  it('is false for a card that is a character on its other half', () => {
    // Put down in Territory it is most often the character, and the table
    // cannot tell which half was played.
    expect(isTerritoryClassEnhancement('GE/Hero', 'Territory')).toBe(false);
    expect(isTerritoryClassEnhancement('EE/Evil Character', 'Territory')).toBe(false);
  });
});

describe('Undo', () => {
  const undo = (of: LoggedAction, at: number) =>
    logged(ME, 'UNDO', { undone: [{ actionType: of.actionType, payload: of.payload }], reshuffled: [] }, { at });

  it('takes the play back, however late', () => {
    const play = batch(ME, ['Make Bricks'], 'hand', 'territory');
    expect(played([play, undo(play, 60)])).toBe(false);
  });

  it('leaves an earlier play standing, and is not a play itself', () => {
    const play = batch(ME, ['Make Bricks'], 'hand', 'territory');
    const other = move(ME, 'Abel', 'hand', 'territory', { at: 5 });
    expect(played([play, other, undo(other, 60)])).toBe(true);
    expect(played([undo(play, 1)])).toBe(false);
  });
});
