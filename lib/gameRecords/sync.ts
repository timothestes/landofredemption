import type { SupabaseClient } from '@supabase/supabase-js';
import { stdbHttpBase } from '@/app/forge/lib/stdbHttp';
import { buildRecord, micros, type Row } from './record';

export type StdbQuery = (query: string) => Promise<Row[]>;

/** Reads the live game server over its HTTP SQL endpoint. */
export function stdbQuery(): StdbQuery {
  const token = process.env.SPACETIMEDB_SERVER_TOKEN;
  const host = process.env.NEXT_PUBLIC_SPACETIMEDB_HOST;
  const db = process.env.NEXT_PUBLIC_SPACETIMEDB_DB_NAME || 'redemption-multiplayer';
  if (!token || !host) throw new Error('Missing SPACETIMEDB_SERVER_TOKEN or NEXT_PUBLIC_SPACETIMEDB_HOST');
  return async (query) => {
    const res = await fetch(`${stdbHttpBase(host)}/v1/database/${db}/sql`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: query,
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`game server answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const [result] = await res.json();
    if (!Array.isArray(result?.rows)) throw new Error('game server sent an answer with no rows');
    const names: string[] = result.schema.elements.map((e: any) => e.name.some);
    return result.rows.map((row: unknown[]) => Object.fromEntries(names.map((n, i) => [n, row[i]])));
  };
}

/**
 * Copies every online game on the live server into `game_records`. The server
 * deletes a finished game about a day after it was created, and a rematch
 * deletes the cards at once, so games are copied while they are being played.
 *
 * A game that fails does not stop the others; the run then throws at the end.
 * Returns how many games were written.
 */
export async function saveGames(query: StdbQuery, sb: SupabaseClient): Promise<number> {
  // The games come first. A Forge or lesson game gets its marker row in the same
  // transaction, so a marker read afterwards cannot be missing for one of them.
  const games = await query(
    `SELECT id, code, status, format, turn_number, current_turn, rng_counter, is_public, created_at, playing_started_at_micros, total_paused_micros FROM game WHERE status != 'waiting'`,
  );
  const ids = async (table: string) => new Set((await query(`SELECT game_id FROM ${table}`)).map((r) => r.game_id));
  const forge = await ids('forge_game');
  const lesson = await ids('lesson_game');
  const solo = await ids('solo_game');
  const kept = games.filter((g) => !forge.has(g.id) && !lesson.has(g.id));

  let written = 0;
  const failures: string[] = [];
  for (const game of kept) {
    try {
      if (await saveGame(query, sb, game, solo.has(game.id))) written++;
    } catch (err) {
      failures.push(`game ${game.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (failures.length > 0) {
    throw new Error(`${failures.length} of ${kept.length} games not saved. ${failures.slice(0, 5).join('; ')}`);
  }
  return written;
}

async function saveGame(query: StdbQuery, sb: SupabaseClient, game: Row, isSolo: boolean): Promise<boolean> {
  const players = await query(
    `SELECT id, seat, deck_id, display_name, paragon, supabase_user_id FROM player WHERE game_id = ${game.id}`,
  );
  // Nobody joined, or the server deleted the game while we were reading.
  if (players.length !== 2) return false;

  // Actions before cards. If a move lands between the two reads, the newest
  // action we saved is older than the server's, so the next run reads it again.
  const actions = await query(
    `SELECT id, player_id, action_type, payload, turn_number, phase, timestamp FROM game_action WHERE game_id = ${game.id}`,
  );
  if (actions.length === 0) return false;
  const lastActionId = Math.max(...actions.map((a) => a.id));

  const { data: saved, error: readError } = await sb
    .from('game_records')
    .select('status, last_action_id, cards')
    .eq('stdb_game_id', game.id)
    .eq('created_at_micros', micros(game.created_at))
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (saved && saved.status === game.status && saved.last_action_id === lastActionId) return false;

  const draws = await query(`SELECT id, player_id, cards, timestamp FROM card_draw WHERE game_id = ${game.id}`);
  const cards = await query(
    `SELECT id, owner_id, original_owner_id, zone, zone_index, is_flipped, is_token, card_name, card_set, card_img_file FROM card_instance WHERE game_id = ${game.id}`,
  );
  const record = {
    ...buildRecord({ game, players, actions, draws, cards, isSolo, savedCards: saved?.cards ?? {} }),
    saved_at: new Date().toISOString(),
  };
  const write = (row: typeof record) =>
    sb.from('game_records').upsert(row, { onConflict: 'stdb_game_id,created_at_micros' });
  let { error } = await write(record);
  // The account id comes from the player's browser, so it may name nobody.
  if (error?.code === '23503') ({ error } = await write({ ...record, seat0_user_id: null, seat1_user_id: null }));
  if (error) throw new Error(error.message);
  return true;
}
