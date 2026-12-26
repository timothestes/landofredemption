import { describe, it, expect } from 'vitest';
import { saveGames } from '../sync';
import type { Row } from '../record';

const UID = '11111111-1111-4111-8111-111111111111';
const MADE = 1_800_000_000_000_000;

function game(over: Row = {}): Row {
  return {
    id: 7, code: 'ABCD', status: 'playing', format: 'Type 1', turn_number: 2, current_turn: 0, rng_counter: 4,
    is_public: true, created_at: [MADE], playing_started_at_micros: MADE, total_paused_micros: 0, ...over,
  };
}
function card(id: number, over: Row = {}): Row {
  return {
    id, owner_id: 1, original_owner_id: 1, zone: 'deck', zone_index: 0, is_flipped: false, is_token: false,
    card_name: `Card ${id}`, card_set: 'S', card_img_file: `${id}`, ...over,
  };
}
function action(id: number, type = 'MOVE_CARD', payload: unknown = {}): Row {
  return { id, player_id: 1, action_type: type, payload: JSON.stringify(payload), turn_number: 1, phase: 'draw', timestamp: [MADE + id] };
}

/** A stand-in for both ends. `db` is what the game server holds; `rows` is what we saved. */
function setup() {
  const db: Record<string, Row[]> = {
    game: [game()],
    player: [
      { id: 2, seat: 1, deck_id: 'd2', display_name: 'Moses', paragon: '', supabase_user_id: 'not-a-uuid' },
      { id: 1, seat: 0, deck_id: 'd1', display_name: 'Ann', paragon: '', supabase_user_id: UID },
    ],
    game_action: [action(1)],
    card_instance: [card(10), card(11)],
    card_draw: [],
    forge_game: [], lesson_game: [], solo_game: [],
  };
  let broken = '';
  const query = async (sql: string) => {
    const table = /FROM (\w+)/.exec(sql)![1];
    if (table === broken) throw new Error(`${table} unreadable`);
    return structuredClone(db[table]);
  };
  const rows: any[] = [];
  let writeErrors: any[] = [];
  const sb: any = {
    from: () => ({
      select: () => {
        const want: Record<string, unknown> = {};
        const q = {
          eq: (k: string, v: unknown) => { want[k] = v; return q; },
          maybeSingle: async () => ({
            data: rows.find((r) => Object.entries(want).every(([k, v]) => r[k] === v)) ?? null, error: null,
          }),
        };
        return q;
      },
      upsert: async (row: any) => {
        const error = writeErrors.shift();
        if (error) return { error };
        const i = rows.findIndex((r) => r.stdb_game_id === row.stdb_game_id && r.created_at_micros === row.created_at_micros);
        if (i < 0) rows.push(row); else rows[i] = row;
        return { error: null };
      },
    }),
  };
  return { db, rows, run: () => saveGames(query, sb), breakTable: (t: string) => { broken = t; }, failWrites: (e: any[]) => { writeErrors = e; } };
}

describe('saveGames', () => {
  it('saves a game that is still being played, and skips it while nothing changes', async () => {
    const s = setup();
    expect(await s.run()).toBe(1);
    expect(s.rows[0]).toMatchObject({ stdb_game_id: 7, status: 'playing', seat0_user_id: UID, seat1_user_id: null, last_action_id: 1 });
    expect(await s.run()).toBe(0);
  });

  it('keeps where a card was first seen when it moves', async () => {
    const s = setup();
    await s.run();
    s.db.card_instance[0] = card(10, { zone: 'hand', zone_index: 3 });
    s.db.game_action.push(action(2));
    await s.run();
    expect(s.rows[0].cards[10].first).toMatchObject({ zone: 'deck', index: 0, afterAction: 1 });
    expect(s.rows[0].cards[10].last).toMatchObject({ zone: 'hand', index: 3, afterAction: 2 });
  });

  it('keeps what each draw put in a hand, in order', async () => {
    const s = setup();
    s.db.card_draw = [
      { id: 6, player_id: 2, cards: '["11"]', timestamp: [MADE + 1] },
      { id: 5, player_id: 1, cards: '["10"]', timestamp: [MADE] },
    ];
    await s.run();
    expect(s.rows[0].game.draws).toEqual([
      { player: 1, cards: ['10'], atMicros: MADE },
      { player: 2, cards: ['11'], atMicros: MADE + 1 },
    ]);
  });

  it.each(['REMATCH_STARTED', 'RELOAD_DECK'])('keeps the old cards after %s deals new ones', async (type) => {
    const s = setup();
    await s.run();
    s.db.card_instance = [card(20), card(21)];
    s.db.game_action.push(action(2, type));
    await s.run();
    expect(Object.keys(s.rows[0].cards)).toEqual(['10', '11', '20', '21']);
  });

  it('follows a win that is taken back', async () => {
    const s = setup();
    s.db.game = [game({ status: 'finished' })];
    s.db.game_action.push(action(2, 'WIN'));
    await s.run();
    s.db.game = [game({ status: 'playing' })];
    s.db.game_action.push(action(3, 'WIN_UNDONE'));
    await s.run();
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0]).toMatchObject({ status: 'playing', last_action_id: 3 });
  });

  it('does not overwrite an old game when the server starts its ids again', async () => {
    const s = setup();
    await s.run();
    s.db.game = [game({ created_at: [MADE + 5_000_000] })];
    await s.run();
    expect(s.rows).toHaveLength(2);
  });

  it('leaves out Forge and lesson games and marks solo ones', async () => {
    const s = setup();
    s.db.game = [game({ id: 7 }), game({ id: 8 }), game({ id: 9 })];
    s.db.forge_game = [{ game_id: 7 }];
    s.db.lesson_game = [{ game_id: 8 }];
    s.db.solo_game = [{ game_id: 9 }];
    await s.run();
    expect(s.rows.map((r) => [r.stdb_game_id, r.is_solo])).toEqual([[9, true]]);
  });

  it.each(['forge_game', 'lesson_game', 'solo_game'])('saves nothing when %s cannot be read', async (table) => {
    const s = setup();
    s.breakTable(table);
    await expect(s.run()).rejects.toThrow('unreadable');
    expect(s.rows).toHaveLength(0);
  });

  it('does not touch a saved game the server deleted while it was being read', async () => {
    const s = setup();
    await s.run();
    s.db.game_action = [];
    expect(await s.run()).toBe(0);
    expect(s.rows[0].actions).toHaveLength(1);
  });

  it('swaps player names for seats, but not a card of the same name', async () => {
    const s = setup();
    s.db.game_action = [action(1, 'WIN', { winnerName: 'Moses', cardName: 'Moses', cards: [{ name: 'Moses' }] })];
    await s.run();
    expect(s.rows[0].actions[0].payload).toEqual({ winnerName: 'seat1', cardName: 'Moses', cards: [{ name: 'Moses' }] });
    expect(JSON.stringify(s.rows[0])).not.toContain('Ann');
  });

  it('saves the other games when one fails, then reports it', async () => {
    const s = setup();
    s.db.game = [game({ id: 7 }), game({ id: 8 })];
    s.failWrites([{ message: 'boom' }]);
    await expect(s.run()).rejects.toThrow('1 of 2 games not saved. game 7: boom');
    expect(s.rows.map((r) => r.stdb_game_id)).toEqual([8]);
  });

  it('drops an account id that names nobody', async () => {
    const s = setup();
    s.failWrites([{ code: '23503', message: 'fk' }]);
    await s.run();
    expect(s.rows[0].seat0_user_id).toBeNull();
  });
});
