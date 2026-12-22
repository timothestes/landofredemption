import { describe, it, expect } from 'vitest';
import { decodeChange, encodeChange, isDeckOrderOnly, isEmptyChange, tookFromDeck, planUndo, recordingDb, type Board, type UndoStep } from '../src/undoJournal';

const ME = 1n;
const OPP = 2n;

type Row = Record<string, any>;

const card = (id: bigint, zone: string, zoneIndex: number, over: Row = {}): Row => ({
  id, gameId: 9n, ownerId: ME, zone, zoneIndex: BigInt(zoneIndex), posX: '', posY: '',
  isFlipped: zone === 'deck', isMeek: false, notes: '', outlineColor: '', isRotated: false,
  equippedToInstanceId: 0n, revealExpiresAt: undefined, revealStartedAt: undefined, ...over,
});

/** Tables keyed by id, frozen like the SDK's, with an id sequence. */
function world(rows: { cards: Row[]; counters?: Row[] }) {
  let next = 1000n;
  const table = (initial: Row[]) => {
    const m = new Map<bigint, Row>(initial.map((r) => [r.id, r]));
    return {
      rows: () => [...m.values()],
      table: Object.freeze({
        insert: (r: Row) => {
          const made = { ...r, id: r.id === 0n ? next++ : r.id };
          m.set(made.id, made);
          return made;
        },
        id: Object.freeze({
          find: (id: bigint) => m.get(id) ?? null,
          update: (r: Row) => { m.set(r.id, r); return r; },
          delete: (id: bigint) => m.delete(id),
        }),
      }),
    };
  };
  const t = {
    CardInstance: table(rows.cards),
    CardCounter: table(rows.counters ?? []),
    Player: table([{ id: ME, topDeckRevealed: false, keepOneUndo: '' }, { id: OPP, topDeckRevealed: false, keepOneUndo: '' }]),
    Game: table([{ id: 9n, currentPhase: 'preparation', battleState: '', battleAttackerSeat: '', lastBattlePlayBySeat: '', rngCounter: 1n }]),
    GameAction: table([]),
    ZoneSearchRequest: table([]),
  };
  const db: any = Object.freeze(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.table])));
  const board = (): Board => ({
    cards: t.CardInstance.rows(), counters: t.CardCounter.rows(), players: t.Player.rows(), game: t.Game.rows()[0],
  });
  return {
    db,
    board,
    /** Run an action and return its journal, having been through storage. */
    act(body: (db: any) => void): Omit<UndoStep, 'shuffledSince'> & { rng: bigint } {
      const rng = t.Game.rows()[0].rngCounter;
      const rec = recordingDb(db);
      body(rec.db);
      return { change: decodeChange(encodeChange(rec.finish().change)), rng };
    },
    undo(...steps: { change: UndoStep['change']; rng: bigint }[]) {
      const plan = planUndo(board(), steps.map((s) => ({ change: s.change, shuffledSince: s.rng !== t.Game.rows()[0].rngCounter })));
      if (!plan.ok) return plan;
      for (const [name, w] of [['CardInstance', plan.cards], ['CardCounter', plan.counters]] as const) {
        w.remove.forEach((id) => db[name].id.delete(id));
        [...w.insert].forEach((r) => db[name].insert(r));
        w.update.forEach((r) => db[name].id.update(r));
      }
      plan.players.forEach((r) => db.Player.id.update(r));
      if (plan.game) db.Game.id.update(plan.game);
      return plan;
    },
    get: (id: bigint) => db.CardInstance.id.find(id),
  };
}

const set = (db: any, id: bigint, over: Row) => db.CardInstance.id.update({ ...db.CardInstance.id.find(id), ...over });
const sorted = (rows: Row[]) => [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));

describe('taking an action back', () => {
  it('puts a card taken from a deck window back at its place in the deck (Tartaros)', () => {
    const w = world({ cards: [0, 1, 2, 3, 4, 5].map((i) => card(BigInt(10 + i), 'deck', i)) });
    const before = sorted(w.board().cards);
    const step = w.act((db) => set(db, 14n, { zone: 'hand', zoneIndex: 0n, isFlipped: false }));
    expect(w.get(14n).zone).toBe('hand');
    expect(w.undo(step)).toMatchObject({ ok: true, reshuffle: [] });
    expect(sorted(w.board().cards)).toEqual(before);
  });

  it('shuffles the deck again when it was shuffled after the card was taken', () => {
    const w = world({ cards: [0, 1, 2].map((i) => card(BigInt(10 + i), 'deck', i)) });
    const step = w.act((db) => set(db, 11n, { zone: 'hand', zoneIndex: 0n }));
    w.db.Game.id.update({ ...w.board().game, rngCounter: 2n });
    expect(w.undo(step)).toMatchObject({ ok: true, reshuffle: [{ ownerId: ME, zone: 'deck' }] });
    expect(w.get(11n).zone).toBe('deck');
  });

  it('does not bring the old deck order back when the action shuffled', () => {
    const w = world({ cards: [card(1n, 'hand', 0), card(10n, 'deck', 0), card(11n, 'deck', 1)] });
    const step = w.act((db) => {
      set(db, 1n, { zone: 'deck', zoneIndex: 1n });
      set(db, 10n, { zoneIndex: 2n });
      set(db, 11n, { zoneIndex: 0n });
      db.Game.id.update({ ...db.Game.id.find(9n), rngCounter: 2n });
    });
    expect(w.undo(step)).toMatchObject({ ok: true, reshuffle: [] });
    expect(w.get(1n).zone).toBe('hand');
    expect([w.get(10n).zoneIndex, w.get(11n).zoneIndex]).toEqual([2n, 0n]);
  });

  it('brings back counters, notes, and what was attached', () => {
    const hero = card(1n, 'territory', 0, { posX: '0.4', posY: '0.5', notes: 'negated' });
    const sword = card(2n, 'territory', 1, { equippedToInstanceId: 1n });
    const w = world({ cards: [hero, sword], counters: [{ id: 5n, cardInstanceId: 1n, color: 'red', count: 3n }] });
    const before = w.board();
    const step = w.act((db) => {
      db.CardCounter.id.delete(5n);
      set(db, 1n, { zone: 'discard', posX: '', posY: '', notes: '' });
      set(db, 2n, { zone: 'discard', zoneIndex: 1n, equippedToInstanceId: 0n });
    });
    expect(w.undo(step)).toMatchObject({ ok: true });
    expect(w.board()).toEqual(before);
  });

  it('brings a deleted token back, and removes one that was made', () => {
    const w = world({ cards: [card(1n, 'territory', 0, { isToken: true })] });
    const gone = w.act((db) => db.CardInstance.id.delete(1n));
    expect(w.undo(gone)).toMatchObject({ ok: true });
    expect(w.get(1n)).toMatchObject({ isToken: true, zone: 'territory' });

    const made = w.act((db) => db.CardInstance.insert(card(0n, 'territory', 1)));
    expect(w.board().cards).toHaveLength(2);
    expect(w.undo(made)).toMatchObject({ ok: true });
    expect(w.board().cards).toHaveLength(1);
  });

  it('reopens a battle that was ended', () => {
    const w = world({ cards: [card(1n, 'battle', 0, { originZone: 'territory' })] });
    w.db.Game.id.update({ ...w.board().game, currentPhase: 'battle', battleState: 'active', battleAttackerSeat: '0' });
    const step = w.act((db) => {
      set(db, 1n, { zone: 'territory', originZone: '' });
      db.Game.id.update({ ...db.Game.id.find(9n), currentPhase: 'discard', battleState: '', battleAttackerSeat: '' });
    });
    expect(w.undo(step)).toMatchObject({ ok: true });
    expect(w.get(1n)).toMatchObject({ zone: 'battle', originZone: 'territory' });
    expect(w.board().game).toMatchObject({ currentPhase: 'battle', battleState: 'active', battleAttackerSeat: '0' });
  });

  it('takes back every call of one click, newest first', () => {
    const w = world({ cards: [card(1n, 'territory', 0), card(2n, 'reserve', 0)] });
    const before = sorted(w.board().cards);
    const first = w.act((db) => set(db, 2n, { zone: 'territory', zoneIndex: 1n }));
    const second = w.act((db) => set(db, 2n, { equippedToInstanceId: 1n }));
    expect(w.undo(second, first)).toMatchObject({ ok: true });
    expect(sorted(w.board().cards)).toEqual(before);
  });

  it('closes the hand up around cards that came and went', () => {
    const w = world({ cards: [card(1n, 'hand', 0), card(2n, 'hand', 1), card(3n, 'hand', 2)] });
    const step = w.act((db) => {
      set(db, 1n, { zone: 'territory', zoneIndex: 0n });
      set(db, 2n, { zoneIndex: 0n });
      set(db, 3n, { zoneIndex: 1n });
    });
    // The player then swapped the two left in hand (not an undo step).
    set(w.db, 2n, { zoneIndex: 1n });
    set(w.db, 3n, { zoneIndex: 0n });
    expect(w.undo(step)).toMatchObject({ ok: true });
    expect(w.board().cards.map((c) => c.zoneIndex).sort()).toEqual([0n, 1n, 2n]);
    expect(w.get(1n)).toMatchObject({ zone: 'hand', zoneIndex: 0n });
  });
});

describe('when the board has moved on', () => {
  it('refuses, and changes nothing, if one of the cards has moved', () => {
    const w = world({ cards: [card(1n, 'hand', 0), card(2n, 'hand', 1)] });
    const step = w.act((db) => {
      set(db, 1n, { zone: 'territory' });
      set(db, 2n, { zone: 'territory' });
    });
    set(w.db, 2n, { zone: 'discard' });
    const before = w.board();
    expect(w.undo(step)).toEqual({ ok: false, reason: 'the cards have moved since' });
    expect(w.board()).toEqual(before);
  });

  it("leaves the other player's later note and counter behind when a card returns to hand", () => {
    const w = world({ cards: [card(1n, 'hand', 0)] });
    const step = w.act((db) => set(db, 1n, { zone: 'territory' }));
    set(w.db, 1n, { notes: 'negated' });
    w.db.CardCounter.insert({ id: 0n, cardInstanceId: 1n, color: 'red', count: 1n });
    expect(w.undo(step)).toMatchObject({ ok: true });
    expect(w.get(1n)).toMatchObject({ zone: 'hand', notes: '' });
    expect(w.board().counters).toEqual([]);
  });

  it('will not close a battle over cards still in it, or put a card into a closed one', () => {
    const w = world({ cards: [card(1n, 'territory', 0), card(2n, 'territory', 0, { ownerId: OPP })] });
    const attack = w.act((db) => {
      set(db, 1n, { zone: 'battle' });
      db.Game.id.update({ ...db.Game.id.find(9n), battleState: 'active' });
    });
    set(w.db, 2n, { zone: 'battle' });
    expect(w.undo(attack)).toEqual({ ok: false, reason: 'there are other cards in the battle' });

    const retreat = w.act((db) => set(db, 1n, { zone: 'territory' }));
    set(w.db, 2n, { zone: 'territory' });
    w.db.Game.id.update({ ...w.board().game, battleState: '' });
    expect(w.undo(retreat)).toEqual({ ok: false, reason: 'that battle is over' });
  });

  it('refuses when someone has already put it back by hand', () => {
    const w = world({ cards: [card(1n, 'territory', 0)] });
    const step = w.act((db) => set(db, 1n, { isMeek: true }));
    set(w.db, 1n, { isMeek: false });
    expect(w.undo(step)).toMatchObject({ ok: false });
  });
});

describe('what counts as a step', () => {
  it('ignores a reveal timer, a shuffle count and writes that change nothing', () => {
    const w = world({ cards: [card(1n, 'hand', 0)] });
    const step = w.act((db) => {
      set(db, 1n, { revealExpiresAt: { micros: 5n } });
      db.Game.id.update({ ...db.Game.id.find(9n), rngCounter: 7n });
      db.Player.id.update({ ...db.Player.id.find(ME) });
    });
    expect(isEmptyChange(step.change)).toBe(true);
  });

  it('notes the first log entry and any request to the opponent', () => {
    const w = world({ cards: [] });
    const rec = recordingDb(w.db);
    const a = rec.db.GameAction.insert({ id: 0n, playerId: ME });
    rec.db.GameAction.insert({ id: 0n, playerId: OPP });
    const r = rec.db.ZoneSearchRequest.insert({ id: 0n });
    const { logged, change } = rec.finish();
    expect(logged).toEqual({ id: a.id, playerId: ME });
    expect(change.requests).toEqual([r.id.toString()]);
  });

  it('knows a look at the deck: a card taken, then the rest put back', () => {
    const w = world({ cards: [card(10n, 'deck', 0), card(11n, 'deck', 1), card(12n, 'deck', 2)] });
    const take = w.act((db) => set(db, 12n, { zone: 'hand', zoneIndex: 0n }));
    const rest = w.act((db) => set(db, 10n, { zoneIndex: 5n }));
    expect([tookFromDeck(take.change), isDeckOrderOnly(take.change)]).toEqual([true, false]);
    expect([tookFromDeck(rest.change), isDeckOrderOnly(rest.change)]).toEqual([false, true]);
  });
});
