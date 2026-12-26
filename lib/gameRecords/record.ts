// Turns the live game server's rows for one game into the record we keep.
// Pure: the reading and writing are in sync.ts.

/** A row of the server's SQL answer, by column name. */
export type Row = Record<string, any>;

interface CardSighting {
  /** The newest logged action when this was read. */
  afterAction: number;
  owner: number;
  zone: string;
  index: number;
  flipped: boolean;
}

export interface RecordedCard {
  name: string;
  set: string;
  img: string;
  token: boolean;
  originalOwner: number;
  /** Where the card was when we first saw it, and most recently. */
  first: CardSighting;
  last: CardSighting;
}

export interface GameRecord {
  stdb_game_id: number;
  created_at_micros: number;
  created_at: string;
  status: string;
  format: string;
  is_solo: boolean;
  turn_number: number;
  seat0_user_id: string | null;
  seat1_user_id: string | null;
  last_action_id: number;
  game: Row;
  players: Row[];
  cards: Record<string, RecordedCard>;
  actions: Row[];
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The server writes a timestamp as a one-element array of microseconds. */
export const micros = (ts: unknown): number => Number(Array.isArray(ts) ? ts[0] : ts);

/** A payload with the players' display names swapped for their seats. Only
 *  fields that hold a person's name are looked at (winnerName, resignedBy…), so
 *  a player called "Moses" does not rename the card. */
export function withoutNames(value: unknown, seatByName: Map<string, string>, key = ''): unknown {
  if (Array.isArray(value)) return value.map((v) => withoutNames(v, seatByName));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutNames(v, seatByName, k)]));
  }
  if (typeof value !== 'string' || !/(Name|By)$/.test(key) || key === 'cardName') return value;
  return seatByName.get(value) ?? value;
}

function parsePayload(payload: string): unknown {
  if (!payload) return null;
  try {
    return JSON.parse(payload);
  } catch {
    return payload;
  }
}

/**
 * Adds what is on the table now to the cards already recorded. A card that is
 * no longer there is kept: a rematch and "reload deck" both delete the card rows
 * and deal new ones with new ids.
 */
export function mergeCards(
  saved: Record<string, RecordedCard>,
  rows: Row[],
  afterAction: number,
): Record<string, RecordedCard> {
  const merged = { ...saved };
  for (const r of rows) {
    const seen: CardSighting = {
      afterAction,
      owner: r.owner_id,
      zone: r.zone,
      index: r.zone_index,
      flipped: r.is_flipped,
    };
    merged[r.id] = {
      name: r.card_name,
      set: r.card_set,
      img: r.card_img_file,
      token: r.is_token,
      originalOwner: r.original_owner_id,
      first: saved[r.id]?.first ?? seen,
      last: seen,
    };
  }
  return merged;
}

export function buildRecord(input: {
  game: Row;
  players: Row[];
  actions: Row[];
  draws: Row[];
  cards: Row[];
  isSolo: boolean;
  savedCards: Record<string, RecordedCard>;
}): GameRecord {
  const { game, isSolo, savedCards } = input;
  const players = [...input.players].sort((a, b) => a.seat - b.seat);
  const actions = [...input.actions].sort((a, b) => a.id - b.id);
  const lastActionId = actions[actions.length - 1].id;
  const seatByName = new Map(players.map((p) => [p.display_name as string, `seat${p.seat}`]));
  const createdAt = micros(game.created_at);
  const userId = (p: Row) => (UUID.test(p.supabase_user_id) ? p.supabase_user_id : null);

  return {
    stdb_game_id: game.id,
    created_at_micros: createdAt,
    created_at: new Date(createdAt / 1000).toISOString(),
    status: game.status,
    format: game.format,
    is_solo: isSolo,
    turn_number: game.turn_number,
    seat0_user_id: userId(players[0]),
    seat1_user_id: userId(players[1]),
    last_action_id: lastActionId,
    game: {
      code: game.code,
      isPublic: game.is_public,
      currentTurn: game.current_turn,
      rngCounter: game.rng_counter,
      playingStartedAtMicros: game.playing_started_at_micros,
      totalPausedMicros: game.total_paused_micros,
      // Every draw, opening hands first: the ids are keys of `cards`, and
      // atMicros matches the log entries of the action that drew.
      draws: [...input.draws]
        .sort((a, b) => a.id - b.id)
        .map((d) => ({ player: d.player_id, cards: JSON.parse(d.cards), atMicros: micros(d.timestamp) })),
    },
    players: players.map((p) => ({ id: p.id, seat: p.seat, deckId: p.deck_id, paragon: p.paragon })),
    cards: mergeCards(savedCards, input.cards, lastActionId),
    actions: actions.map((a) => ({
      id: a.id,
      player: a.player_id,
      type: a.action_type,
      payload: withoutNames(parsePayload(a.payload), seatByName),
      turn: a.turn_number,
      phase: a.phase,
      atMicros: micros(a.timestamp),
    })),
  };
}
