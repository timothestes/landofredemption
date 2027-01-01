import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// index.ts cannot be imported under node, so its reducers are read from its
// text. A reducer that changes the board but is missing from undo is how Undo
// came to do nothing after Tartaros, so each one has to be wrapped in
// `undoable` or named here with the reason it is not.
const NOT_UNDOABLE: Record<string, string[]> = {
  'game lifecycle, before or between turns': [
    'create_game', 'join_game', 'create_solo_game', 'create_lesson_game', 'end_lesson_game', 'solo_swap_seat',
    'create_forge_game', 'join_forge_game', 'request_rematch', 'respond_rematch', 'cancel_rematch', 'undo_game_end',
    'leave_game', 'resign_game', 'claim_timeout_victory', 'end_turn', 'reload_deck', 'update_lobby_message',
    'set_game_public', 'set_game_private',
    'pregame_acknowledge_roll', 'pregame_choose_first', 'pregame_acknowledge_first', 'pregame_skip_to_reveal',
    'pregame_change_deck', 'pregame_submit_stars', 'pregame_resolve_star', 'pregame_finish_souls',
  ],
  'scheduled, connection and admin': [
    'handle_disconnect_timeout', 'handle_choose_first_timeout', 'handle_reveal_timeout', 'handle_pregame_idle_timeout',
    'handle_stop_hold_timeout', 'handle_hand_reveal_timeout', 'cleanup_stale_games', 'expire_spectator_hand_request', 'register_presence',
    'set_forge_server_identity', 'forge_authorize_seat',
  ],
  'asking, answering and talking': [
    'request_pause', 'respond_to_pause', 'request_resume', 'respond_to_resume', 'cancel_pause_request',
    'set_turn_stop', 'release_turn_stop', 'send_chat', 'send_emote', 'pass_initiative', 'request_zone_search',
    'request_lesson_priority', 'request_opponent_action', 'approve_zone_search', 'deny_zone_search', 'cancel_zone_search',
    'complete_zone_search', 'log_search_deck', 'log_look_at_top', 'log_deck_search_no_shuffle', 'set_player_option',
    'join_as_spectator', 'leave_as_spectator', 'kick_spectator', 'set_share_hand_with_spectators',
    'request_spectator_hand_reveal',
  ],
  'a deck once shuffled stays shuffled, a die once rolled stays rolled': [
    'shuffle_deck', 'shuffle_soul_deck', 'shuffle_opponent_deck', 'roll_dice',
  ],
  'what was seen was seen': [
    'reveal_card_in_hand', 'toggle_reveal_hand', 'toggle_reveal_reserve', 'reveal_cards', 'clear_revealed_cards',
    'activate_stars',
  ],
  'tidying within a zone': ['reorder_hand', 'reorder_lob', 'update_card_position', 'organize_my_territory'],
  'undo itself': ['undo_last_action', 'undo_keep_one_shuffle_draw'],
};

const src = readFileSync(fileURLToPath(new URL('../src/index.ts', import.meta.url)), 'utf8');
const reducers = [...src.matchAll(/^export const (\w+) = spacetimedb\.reducer\(([\s\S]*?)^\);/gm)].map((m) => ({
  name: m[1],
  wrapped: m[2].match(/^  undoable\('(\w+)', /m)?.[1],
}));

describe('undo coverage', () => {
  const listed = Object.values(NOT_UNDOABLE).flat();

  it('finds the reducers', () => {
    expect(reducers.length).toBeGreaterThan(100);
  });

  it('every reducer is undoable or listed as not', () => {
    const unaccounted = reducers.filter((r) => !r.wrapped && !listed.includes(r.name)).map((r) => r.name);
    expect(unaccounted).toEqual([]);
  });

  it('none is both, and the list names real reducers', () => {
    const plain = reducers.filter((r) => !r.wrapped).map((r) => r.name);
    expect(listed.filter((name) => !plain.includes(name))).toEqual([]);
  });

  it('each wrapper carries its own reducer name', () => {
    expect(reducers.filter((r) => r.wrapped && r.wrapped !== r.name)).toEqual([]);
  });
});
