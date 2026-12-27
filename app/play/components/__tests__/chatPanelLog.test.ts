import { describe, it, expect } from 'vitest';

import { formatActionType, nodeToText, undoToastText } from '../ChatPanel';

/**
 * Guards on the two pure pieces of the game log.
 *
 * `formatActionType` falls back to `actionType.toLowerCase().replace(/_/g,' ')`
 * for anything it doesn't know, which is silent: an unhandled type renders as
 * plausible-looking lowercase prose rather than throwing. That is how the
 * end-of-game line came to read "alice win" — the single most consequential
 * entry in the log, with the soul count that decided the game discarded.
 *
 * `nodeToText` is what search indexes, and it can only see props it knows
 * about. When it silently returned '' for multi-card lines, search claimed a
 * card had never been discarded.
 */

const asText = (node: ReturnType<typeof formatActionType>) => nodeToText(node);

describe('formatActionType — how the game ended', () => {
  it('renders a soul-goal win with the count and the goal for the format', () => {
    const out = asText(
      formatActionType('WIN', JSON.stringify({ winnerName: 'Alice', soulCount: 5, format: 'Limited' })),
    );
    expect(out).toContain('won the game');
    expect(out).toContain('5/5 souls rescued');
  });

  it('uses the T2 goal of 7 souls', () => {
    const out = asText(
      formatActionType('WIN', JSON.stringify({ winnerName: 'Alice', soulCount: 7, format: 'T2' })),
    );
    expect(out).toContain('7/7 souls rescued');
  });

  it('distinguishes the two TIMEOUT reasons, which are logged against opposite players', () => {
    // claimed_by_opponent is logged by the WINNER…
    expect(asText(formatActionType('TIMEOUT', JSON.stringify({ reason: 'claimed_by_opponent' }))))
      .toContain('won the game');
    // …and disconnect_timeout by the player who dropped.
    expect(asText(formatActionType('TIMEOUT', JSON.stringify({ reason: 'disconnect_timeout' }))))
      .toContain('lost the game');
  });

  it('never renders a bare snake-case action type for an end-of-game event', () => {
    for (const type of ['WIN', 'TIMEOUT', 'DISCONNECT_TIMEOUT_WARNING']) {
      // No payload at all — must still fall back to a label, not the raw type.
      const out = asText(formatActionType(type));
      expect(out).not.toBe(type.toLowerCase().replace(/_/g, ' '));
      expect(out.length).toBeGreaterThan(0);
    }
  });
});

describe('formatActionType — collapsed runs of a repeated action', () => {
  it('renders a draw run as one counted line', () => {
    const out = asText(
      formatActionType('DRAW_REPEAT', JSON.stringify({ count: 8, of: 'DRAW' })),
    );
    expect(out).toBe('drew 8 cards');
  });

  it('falls back rather than inventing a phrase for an unknown grouped type', () => {
    const out = asText(formatActionType('MYSTERY_REPEAT', JSON.stringify({ count: 3, of: 'MYSTERY' })));
    expect(out).not.toContain('3');
  });
});

describe('nodeToText — what search can actually find', () => {
  it('reads a single card name off a HoverableCard-style `name` prop', () => {
    const out = asText(
      formatActionType(
        'MOVE_CARD',
        JSON.stringify({ cardName: 'Angel at Shur (Wa)', cardImgFile: 'Angel_at_Shur_(Wa)', to: 'territory' }),
      ),
    );
    expect(out).toContain('Angel at Shur (Wa)');
  });

  it('reads every card out of a multi-card line', () => {
    // MOVE_CARDS_BATCH renders through CardNameList, which passes a `cards`
    // array and neither `name` nor `children` — it used to flatten to '', so
    // none of these names were searchable. Multi-card moves are the common
    // case on a phone (drag-select several, discard them at once).
    const out = asText(
      formatActionType(
        'MOVE_CARDS_BATCH',
        // Server shape (spacetimedb/src/index.ts): { name, img, from } per card.
        JSON.stringify({
          count: 2,
          toZone: 'discard',
          cards: [
            { name: 'Angel at Shur (Wa)', img: 'Angel_at_Shur_(Wa)', from: 'territory' },
            { name: 'Angel Chariots (Wa)', img: 'Angel_Chariots_(Wa)', from: 'territory' },
          ],
        }),
      ),
    );
    expect(out).toContain('Angel at Shur (Wa)');
    expect(out).toContain('Angel Chariots (Wa)');
  });
});

describe("formatActionType — Philip's Daughters", () => {
  it('reads the counts off a keep-one shuffle and draw', () => {
    const out = asText(
      formatActionType('KEEP_ONE_SHUFFLE_DRAW', JSON.stringify({ shuffled: 4, requestedShuffle: 4, drawn: 4, requestedDraw: 4 })),
    );
    expect(out).toContain('kept 1 card');
    expect(out).toContain('shuffled 4');
    expect(out).toContain('drew 4');
  });

  it('says why nothing was drawn on the shuffle-only variant', () => {
    const out = asText(
      formatActionType('KEEP_ONE_SHUFFLE_DRAW', JSON.stringify({ shuffled: 3, requestedShuffle: 3, drawn: 0, requestedDraw: 0, drawSkipped: true })),
    );
    expect(out).toContain('shuffled 3');
    expect(out).toContain('draw prevented');
    expect(out).not.toContain('drew 0');
  });

  it('describes the undo as a restore, never as bare snake case', () => {
    const out = asText(formatActionType('UNDO_KEEP_ONE_SHUFFLE_DRAW', JSON.stringify({ shuffled: 2, drawn: 2 })));
    expect(out).toContain('undid Philip’s Daughters');
    expect(out).toContain('2 cards back in hand');
    // The undo reshuffles rather than restoring the old order — say so.
    expect(out).toContain('deck shuffled');
    expect(out).not.toContain('order restored');
    expect(asText(formatActionType('UNDO_KEEP_ONE_SHUFFLE_DRAW'))).not.toBe('undo keep one shuffle draw');
  });
});

// The row renderer prefixes the actor's name, so each of these is the tail of
// "<roll winner> …" (or "<first player> …" for GAME_STARTED).
describe('formatActionType — who chose to go first', () => {
  const names = { '1': 'Alice', '2': 'Bob' };
  const chose = (chosenPlayerId: string, chosenName: string, playerNames: Record<string, string> = names) =>
    asText(formatActionType('CHOSE_WHO_GOES_FIRST', JSON.stringify({ chosenPlayerId, chosenName }), playerNames, '1', '2'));

  it('says the roll winner chose to go first themselves', () => {
    expect(chose('1', 'Alice')).toBe('chose to go first');
  });

  it('names the opponent when the roll winner hands over the first turn', () => {
    expect(chose('2', 'Bob')).toBe('chose Bob to go first');
  });

  it('goes by player id, so two players with the same name still read correctly', () => {
    expect(chose('2', 'Alice', { '1': 'Alice', '2': 'Alice' })).toBe('chose Alice to go first');
  });

  it('says so when the roll winner changed their choice during the reveal', () => {
    const changed = (chosenPlayerId: string, chosenName: string) =>
      asText(formatActionType('CHOSE_WHO_GOES_FIRST', JSON.stringify({ chosenPlayerId, chosenName, changed: true }), names, '1', '2'));
    expect(changed('1', 'Alice')).toBe('changed their choice — will go first');
    expect(changed('2', 'Bob')).toBe('changed their choice — Bob goes first');
  });

  it('never claims a choice when the timer ran out', () => {
    const out = asText(formatActionType('WENT_FIRST_BY_DEFAULT', '{}', names, '1', '2'));
    expect(out).toContain('did not choose in time');
    expect(out).not.toContain('chose');
  });

  it('reads the game-start line as a fact about its actor, the first player', () => {
    const out = asText(
      formatActionType('GAME_STARTED', JSON.stringify({ chosenSeat: '0', chosenName: 'Alice' }), names, '1', '2'),
    );
    expect(out).toBe('takes the first turn');
  });
});

describe('formatActionType — Concealed Riches exchange', () => {
  const payload = JSON.stringify({
    sourceCardName: 'Concealed Riches (GoC)',
    sourceCardImgFile: '008-Concealed-Riches-R',
    count: 1,
    gave: [{ name: 'Angel at Shur (Wa)', img: 'a' }],
    took: [{ name: 'Angel Food (L)', img: 'b' }],
  });

  it('names what came from Reserve to the opponent, never what went in from hand', () => {
    const out = asText(formatActionType('EXCHANGE_HAND_WITH_RESERVE', payload, {}, '1', '2')).replace(/\s+/g, ' ');
    expect(out).toContain('took Angel Food (L)');
    expect(out).not.toContain('Angel at Shur');
    expect(out).not.toContain('only visible to you');
  });

  it('shows the actor both sides', () => {
    const out = asText(formatActionType('EXCHANGE_HAND_WITH_RESERVE', payload, {}, '1', '1')).replace(/\s+/g, ' ');
    expect(out).toContain('gave Angel at Shur (Wa)');
    expect(out).toContain('took Angel Food (L)');
  });
});

describe('Undo', () => {
  const move = (cardName: string) => ({
    actionType: 'MOVE_CARD',
    payload: JSON.stringify({ from: 'deck', to: 'hand', cardName, cardImgFile: '' }),
  });

  it('says what was taken back, in the words of the entry it took back', () => {
    const payload = JSON.stringify({ undone: [move('Abel')], reshuffled: ['7'] });
    const log = asText(formatActionType('UNDO', payload));
    expect(log).toContain('took back:');
    expect(log).toContain('Abel');
    expect(log).toContain('deck shuffled again');
    expect(undoToastText(payload)).toMatch(/^Undid: .*Abel/);
  });

  it('shortens a long list, and copes with an action that logged nothing', () => {
    const payload = JSON.stringify({ undone: ['A', 'B', 'C', 'D', 'E'].map(move), reshuffled: [] });
    expect(asText(formatActionType('UNDO', payload))).toContain('and 2 more');
    expect(undoToastText(payload)).toMatch(/^Undid: .*A.* and 4 more$/);
    expect(undoToastText(JSON.stringify({ undone: [], reshuffled: [] }))).toBe('Undone');
  });
});

describe('Negate', () => {
  const drew = { actionType: 'DRAW_MULTIPLE', playerId: '2', payload: JSON.stringify({ count: '2', cards: [{ name: 'Abel', img: '' }, { name: 'Cain', img: '' }] }) };
  const payload = (over = {}) => JSON.stringify({ cardName: 'Philistine Raiders', cardImgFile: '', undone: [drew], reshuffled: [], stayed: 0, ...over });

  it('says what went back, without naming cards the other player drew', () => {
    const seen = (viewer: string) => asText(formatActionType('NEGATE', payload(), {}, '1', viewer));
    expect(seen('1')).toContain('Philistine Raiders');
    expect(seen('1')).toContain('drew 2');
    expect(seen('1')).not.toContain('Abel');
    expect(seen('2')).toContain('Abel');
  });

  it('says when cards stayed, and when there was nothing to put back', () => {
    expect(asText(formatActionType('NEGATE', payload({ stayed: 1 }), {}, '1', '1'))).toContain('1 card had moved since and stays');
    expect(asText(formatActionType('NEGATE', payload({ undone: [], nothingBack: true }), {}, '1', '1'))).toContain('nothing went back');
  });
});
