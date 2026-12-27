// The undo journal: what one action changed, and how to put it back.
//
// `recordingDb` wraps ctx.db so that every write a reducer makes to a card, a
// counter, the Game row or a Player row is noted, whatever code path made it.
// `finish()` turns that into an UndoChange, which is stored as JSON on an
// UndoEntry row. `planUndo` takes the board as it is now plus the entries to
// take back, and works out the row writes. Nothing here imports spacetimedb,
// so all of it is unit-testable.
//
// A new reducer needs no undo code of its own: wrap it in `undoable` (index.ts).

import { isCharacterCard } from './cardAbilities';
import { makeFreeSpotAllocator } from './battlePlacement';

type Row = Record<string, any>;

/** One row's change. `b`/`a` hold only the columns that differ; a full row
 *  when the row was deleted (`a` null) or created (`b` null). */
export interface RowChange {
  id: string;
  b: Row | null;
  a: Row | null;
  /** Cards only: where the action left the card. */
  zone?: string;
  ownerId?: bigint;
}

export interface UndoChange {
  cards: RowChange[];
  counters: RowChange[];
  players: RowChange[];
  /** Game columns before and after. */
  game: { b: Row; a: Row } | null;
  /** Requests to the opponent the action sent (Philip's Daughters asks them to
   *  do their half). Withdrawn with it. */
  requests: string[];
}

/** Never restored: a face-up flash is a timer, not a board state. */
const CARD_SKIP = new Set(['revealExpiresAt', 'revealStartedAt']);
/** The rest of Game is clocks, rematch state, the RNG and the result. */
const GAME_FIELDS = ['currentPhase', 'battleState', 'battleAttackerSeat', 'lastBattlePlayBySeat'];
const PLAYER_FIELDS = ['topDeckRevealed', 'keepOneUndo'];

const IN_PLAY = new Set(['territory', 'land-of-bondage', 'battle']);
const DECKS = new Set(['deck', 'soul-deck']);

// --------------------------------------------------------------- recording ---

interface Tracked {
  before: Row | null;
  after: Row | null;
}

export interface LoggedAction {
  id: bigint;
  playerId: bigint;
}

/** A stand-in for ctx.db that notes writes. Reads and other tables pass through. */
export function recordingDb(db: any): {
  db: any;
  finish: () => { change: UndoChange; logged: LoggedAction | null };
} {
  const maps = {
    CardInstance: new Map<string, Tracked>(),
    CardCounter: new Map<string, Tracked>(),
    Player: new Map<string, Tracked>(),
    Game: new Map<string, Tracked>(),
  };
  let logged: LoggedAction | null = null;
  const requests: string[] = [];

  const track = (name: keyof typeof maps) => {
    const table = db[name];
    const seen = maps[name];
    const note = (id: bigint, after: Row | null) => {
      const key = id.toString();
      const t = seen.get(key);
      if (t) t.after = after;
      else seen.set(key, { before: table.id.find(id) ?? null, after });
    };
    return Object.create(table, {
      insert: {
        value: (row: Row) => {
          const made = table.insert(row);
          seen.set(made.id.toString(), { before: null, after: made });
          return made;
        },
      },
      id: {
        value: Object.create(table.id, {
          update: {
            value: (row: Row) => {
              note(row.id, row);
              return table.id.update(row);
            },
          },
          delete: {
            value: (id: bigint) => {
              note(id, null);
              return table.id.delete(id);
            },
          },
        }),
      },
    });
  };

  const props: PropertyDescriptorMap = {
    ZoneSearchRequest: {
      value: Object.create(db.ZoneSearchRequest, {
        insert: {
          value: (row: Row) => {
            const made = db.ZoneSearchRequest.insert(row);
            requests.push(made.id.toString());
            return made;
          },
        },
      }),
    },
    GameAction: {
      value: Object.create(db.GameAction, {
        insert: {
          value: (row: Row) => {
            const made = db.GameAction.insert(row);
            logged ??= { id: made.id, playerId: made.playerId };
            return made;
          },
        },
      }),
    },
  };
  for (const name of Object.keys(maps) as Array<keyof typeof maps>) props[name] = { value: track(name) };

  return {
    db: Object.create(db, props),
    finish: () => {
      const game = [...maps.Game.values()][0];
      const gameDiff = game?.before && game.after ? diff(game.before, game.after, GAME_FIELDS) : null;
      return {
        change: {
          cards: changesOf(maps.CardInstance, true),
          counters: changesOf(maps.CardCounter, false),
          players: changesOf(maps.Player, false, PLAYER_FIELDS),
          game: gameDiff,
          requests,
        },
        logged,
      };
    },
  };
}

function diff(before: Row, after: Row, fields: string[]): { b: Row; a: Row } | null {
  const b: Row = {};
  const a: Row = {};
  let any = false;
  for (const f of fields) {
    if (before[f] === after[f]) continue;
    b[f] = before[f];
    a[f] = after[f];
    any = true;
  }
  return any ? { b, a } : null;
}

const storable = (row: Row): Row =>
  Object.fromEntries(Object.entries(row).filter(([k]) => !CARD_SKIP.has(k)));

function changesOf(seen: Map<string, Tracked>, isCard: boolean, fields?: string[]): RowChange[] {
  const out: RowChange[] = [];
  for (const [id, { before, after }] of seen) {
    if (!before && !after) continue; // made and removed by the same action
    if (!before || !after) {
      if (fields) continue; // player rows are never created or removed by an action
      out.push({ id, b: before && storable(before), a: after && storable(after) });
      continue;
    }
    const d = diff(before, after, fields ?? Object.keys(before).filter((k) => !CARD_SKIP.has(k)));
    if (!d) continue;
    out.push(isCard ? { id, ...d, zone: after.zone, ownerId: after.ownerId } : { id, ...d });
  }
  return out;
}

export function isEmptyChange(c: UndoChange): boolean {
  return !c.game && c.cards.length === 0 && c.counters.length === 0 && c.players.length === 0;
}

/** Only the order inside a deck changed, which nobody can see. */
export function isDeckOrderOnly(c: UndoChange): boolean {
  return !c.game && c.counters.length === 0 && c.players.length === 0 && c.cards.length > 0
    && c.cards.every((ch) => ch.b && ch.a && DECKS.has(ch.zone ?? '') && Object.keys(ch.b).every((f) => f === 'zoneIndex'));
}

export function tookFromDeck(c: UndoChange): boolean {
  return c.cards.some((ch) => ch.b && ch.a && DECKS.has(ch.b.zone) && !DECKS.has(ch.zone ?? ''));
}

export const encodeChange = (c: UndoChange): string =>
  JSON.stringify(c, (_k, v) => (typeof v === 'bigint' ? { $n: v.toString() } : v));

export const decodeChange = (json: string): UndoChange =>
  JSON.parse(json, (_k, v) => (v && typeof v === 'object' && typeof v.$n === 'string' ? BigInt(v.$n) : v));

// ---------------------------------------------------------------- planning ---

export interface Board {
  cards: Row[];
  counters: Row[];
  players: Row[];
  game: Row;
}

export interface UndoStep {
  change: UndoChange;
  /** Something random (a shuffle, above all) has happened since just before
   *  this action, so the old deck order must not come back. */
  shuffledSince: boolean;
  /** UndoEntry.groupId: steps of one click share it. A negate tells an exchange from a band by it. */
  groupId?: bigint;
}

/** Undo for a negated card. A card that has moved since stays where it is and
 *  the rest go back; Undo proper refuses the step instead. */
export interface NegateUndo {
  /** The negated card: it stays in play, but comes back if its own ability
   *  took it out of play. */
  cardId: string;
}

export interface DeckRef {
  ownerId: bigint;
  zone: string;
}

export type UndoPlan =
  | {
      ok: true;
      cards: { update: Row[]; insert: Row[]; remove: bigint[] };
      counters: { update: Row[]; insert: Row[]; remove: bigint[] };
      players: Row[];
      game: Row | null;
      /** Decks a card went back into after a shuffle: shuffle them again, or
       *  the player would know where that card is. */
      reshuffle: DeckRef[];
      /** Cards a negate left alone because they had moved since. */
      stayed: number;
    }
  | { ok: false; reason: string };

const refuse = (reason: string): UndoPlan => ({ ok: false, reason });
const MOVED_ON = 'the cards have moved since';

/** Work out the writes that take `steps` back, newest first. All or nothing. */
export function planUndo(board: Board, steps: UndoStep[], negate?: NegateUndo): UndoPlan {
  const byId = (rows: Row[]) => new Map<string, Row>(rows.map((r) => [r.id.toString(), r]));
  const oldCards = byId(board.cards);
  const oldCounters = byId(board.counters);
  const oldPlayers = byId(board.players);
  const cards = new Map(oldCards);
  const counters = new Map(oldCounters);
  const players = new Map(oldPlayers);
  let game = board.game;

  /** Piles a card joined or left, and cards put somewhere by this undo. */
  const piles = new Set<string>();
  const placed = new Set<string>();
  const decks = new Map<string, DeckRef>();
  const pile = (c: Row) => `${c.ownerId}|${c.zone}`;
  const stayed = new Set<string>();
  const wentHome = new Set<string>();
  const dropCounters = (cardId: bigint) => {
    for (const [k, c] of counters) if (c.cardInstanceId === cardId) counters.delete(k);
  };

  /** A character a negated band brought in leaves for its Territory, with what is on it. */
  const sendHome = (c: Row, ownerId: bigint) => {
    const there = [...cards.values()].filter((o) => o.zone === 'territory' && o.ownerId === ownerId);
    const spot = makeFreeSpotAllocator(there.map((o) => ({ x: parseFloat(o.posX), y: parseFloat(o.posY) }))
      .filter((o) => !Number.isNaN(o.x) && !Number.isNaN(o.y)))();
    let zoneIndex = there.reduce((m, o) => (o.zoneIndex > m ? o.zoneIndex : m), -1n);
    const on = [...cards.values()].filter((o) => o.equippedToInstanceId === c.id && o.zone === 'battle');
    for (const o of [c, ...on]) {
      zoneIndex += 1n;
      placed.add(o.id.toString());
      wentHome.add(o.id.toString());
      cards.set(o.id.toString(), {
        ...o, ownerId: o === c ? ownerId : o.ownerId, zone: 'territory', zoneIndex,
        posX: String(spot.x), posY: String(spot.y), originZone: '', originPosX: '', originPosY: '',
      });
    }
  };

  const tookOutOfBattle = (change: UndoChange) => change.cards.some((ch) => ch.b && ch.a && ch.b.zone === 'battle');

  for (const { change, shuffledSince, groupId } of steps) {
    const drew = change.cards.some((ch) => ch.b && ch.a && DECKS.has(ch.b.zone) && ch.zone === 'hand');
    const exchanged = steps.some((s) => (s.change === change || (groupId !== undefined && s.groupId === groupId)) && tookOutOfBattle(s.change));
    for (const ch of change.cards) {
      const cur = cards.get(ch.id);

      if (negate) {
        // It stays in play whatever is put back, unless it left play itself.
        if (wentHome.has(ch.id)) continue; // its character took it along
        if (ch.id === negate.cardId && !(ch.b && IN_PLAY.has(ch.b.zone) && !IN_PLAY.has(ch.zone ?? ''))) continue;
        // A drawn Lost Soul is put in play and replaced by game rule, not by the draw.
        if (drew && ch.b && ch.a && DECKS.has(ch.b.zone) && ch.zone === 'land-of-bondage') continue;
        const goesToBattle = ch.b?.zone === 'battle';
        const movedOn = ch.a
          ? !!ch.b && (!cur || cur.zone !== ch.zone || cur.ownerId !== ch.ownerId)
            && !Object.keys(ch.b).every((f) => f === 'zoneIndex')
          : !!cur;
        if (movedOn || (goesToBattle && game.battleState === '')) {
          stayed.add(ch.id);
          continue;
        }
        if (cur && ch.b && ch.a && cur.zone === 'battle' && 'zone' in ch.b && !exchanged && isCharacterCard({ cardType: cur.cardType })) {
          sendHome(cur, ch.b.ownerId ?? cur.ownerId);
          continue;
        }
      }

      if (!ch.b) {
        // The action made this card (a token).
        if (!cur) continue;
        piles.add(pile(cur));
        cards.delete(ch.id);
        dropCounters(cur.id);
        continue;
      }

      if (!ch.a) {
        // The action removed this card.
        if (cur) return refuse(MOVED_ON);
        const row = { ...ch.b, revealExpiresAt: undefined, revealStartedAt: undefined };
        cards.set(ch.id, row);
        placed.add(ch.id);
        piles.add(pile(row));
        continue;
      }

      const moved = 'zone' in ch.b || 'ownerId' in ch.b;
      const onlyOrder = Object.keys(ch.b).every((f) => f === 'zoneIndex');
      const inPlace = !!cur && cur.zone === ch.zone && cur.ownerId === ch.ownerId;
      if (!cur || !inPlace) {
        // A pile closing up around another card is not worth refusing over.
        if (onlyOrder) continue;
        return refuse(MOVED_ON);
      }

      if (!moved) {
        const next = { ...cur };
        for (const f of Object.keys(ch.b)) {
          if (f === 'zoneIndex' && shuffledSince && DECKS.has(cur.zone)) continue;
          if (cur[f] === ch.a[f]) next[f] = ch.b[f];
        }
        cards.set(ch.id, next);
        continue;
      }

      const toZone: string = ch.b.zone ?? cur.zone;
      const next: Row = { ...cur };
      if (IN_PLAY.has(cur.zone) && !IN_PLAY.has(toZone)) {
        // Whatever was put on it since does not follow it off the table.
        Object.assign(next, { notes: '', outlineColor: '', isMeek: false, isRotated: false, equippedToInstanceId: 0n });
        dropCounters(cur.id);
      }
      Object.assign(next, ch.b, { revealExpiresAt: undefined, revealStartedAt: undefined });
      if (shuffledSince && DECKS.has(toZone)) decks.set(pile(next), { ownerId: next.ownerId, zone: toZone });
      piles.add(pile(cur));
      piles.add(pile(next));
      placed.add(ch.id);
      cards.set(ch.id, next);
    }

    for (const ch of change.counters) {
      const cur = counters.get(ch.id);
      if (!ch.b) counters.delete(ch.id);
      else if (!ch.a) {
        if (!cur && cards.has(ch.b.cardInstanceId.toString())) counters.set(ch.id, ch.b);
      } else if (cur) counters.set(ch.id, { ...cur, ...unchangedSince(cur, ch) });
    }
    // What a player has turned on, the phase and the battle are not the card's doing.
    if (negate) continue;
    for (const ch of change.players) {
      const cur = players.get(ch.id);
      if (cur && ch.b) players.set(ch.id, { ...cur, ...unchangedSince(cur, ch) });
    }
    if (change.game) game = { ...game, ...unchangedSince(game, change.game) };
  }

  // A card in Battle with no battle open is drawn nowhere.
  if (game.battleState === '') {
    const closing = board.game.battleState !== '';
    for (const [k, c] of cards) {
      if (c.zone !== 'battle') continue;
      if (placed.has(k)) return refuse('that battle is over');
      if (closing) return refuse('there are other cards in the battle');
    }
  }

  // Links to a card that is gone, or that this undo sent elsewhere.
  for (const [k, c] of cards) {
    if (!c.equippedToInstanceId) continue;
    const hostKey = c.equippedToInstanceId.toString();
    const host = cards.get(hostKey);
    const touched = placed.has(hostKey) || placed.has(k) || oldCards.has(hostKey) !== !!host;
    if (touched && host?.zone !== c.zone) cards.set(k, { ...c, equippedToInstanceId: 0n });
  }

  closeUpPiles(cards, piles, placed);

  const diffRows = (old: Map<string, Row>, now: Map<string, Row>) => {
    const update: Row[] = [];
    const insert: Row[] = [];
    const remove: bigint[] = [];
    for (const [k, r] of now) {
      const was = old.get(k);
      if (!was) insert.push(r);
      else if (Object.keys(r).some((f) => r[f] !== was[f])) update.push(r);
    }
    for (const [k, r] of old) if (!now.has(k)) remove.push(r.id);
    return { update, insert, remove };
  };
  const cardWrites = diffRows(oldCards, cards);
  const counterWrites = diffRows(oldCounters, counters);
  const playerWrites = diffRows(oldPlayers, players).update;
  const gameChanged = GAME_FIELDS.some((f) => game[f] !== board.game[f]);
  const writes = [cardWrites, counterWrites].some((w) => w.update.length + w.insert.length + w.remove.length > 0);
  if (!writes && playerWrites.length === 0 && !gameChanged) return refuse('it has already been changed back');

  return {
    ok: true,
    cards: cardWrites,
    counters: counterWrites,
    players: playerWrites,
    game: gameChanged ? game : null,
    reshuffle: [...decks.values()],
    stayed: stayed.size,
  };
}

/** The old values of the columns nobody has changed since the action. */
function unchangedSince(cur: Row, ch: { b: Row | null; a: Row | null }): Row {
  const out: Row = {};
  for (const f of Object.keys(ch.b ?? {})) if (cur[f] === ch.a?.[f]) out[f] = ch.b![f];
  return out;
}

/** Hands and Lands of Bondage count 0, 1, 2…; a deck must have no two cards at
 *  one place. The shared Paragon Land of Bondage keeps its gaps. */
function closeUpPiles(cards: Map<string, Row>, piles: Set<string>, placed: Set<string>): void {
  for (const key of piles) {
    const [owner, zone] = key.split('|');
    const isDeck = DECKS.has(zone);
    const counted = zone === 'hand' || (zone === 'land-of-bondage' && owner !== '0');
    if (!isDeck && !counted) continue;
    const rows = [...cards.entries()].filter(([, c]) => c.zone === zone && c.ownerId.toString() === owner);
    if (isDeck && new Set(rows.map(([, c]) => c.zoneIndex)).size === rows.length) continue;
    rows.sort(([ka, a], [kb, b]) =>
      a.zoneIndex < b.zoneIndex ? -1
      : a.zoneIndex > b.zoneIndex ? 1
      : Number(placed.has(kb)) - Number(placed.has(ka)));
    rows.forEach(([k, c], i) => {
      if (c.zoneIndex !== BigInt(i)) cards.set(k, { ...c, zoneIndex: BigInt(i) });
    });
  }
}
