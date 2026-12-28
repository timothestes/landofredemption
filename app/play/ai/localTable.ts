/**
 * The online play table, without a server.
 *
 * MultiplayerCanvas and useGameState read everything from a SpacetimeDB
 * connection: rows in, reducer calls out. For a game against the computer this
 * stands in for that connection, so the very same table shows a game that runs
 * in the browser. Rows are put in with `commit`; every reducer the table calls
 * goes to `onReducer`.
 */

import { ConnectionId, Identity } from 'spacetimedb';
import type { DbConnectionBuilder } from '@/lib/spacetimedb/module_bindings';

type Row = Record<string, unknown>;
type Listener = (ctx: { event: { id: string } }, a: Row, b?: Row) => void;

const keyOf = (row: Row) => row.id ?? row.gameId;
const sameRow = (a: Row, b: Row) => Object.keys(b).every((k) => a[k] === b[k]);

class LocalRows {
  rows: Row[] = [];
  readonly listeners = { insert: new Set<Listener>(), delete: new Set<Listener>(), update: new Set<Listener>() };
  iter = () => this.rows;
  onInsert = (f: Listener) => this.listeners.insert.add(f);
  removeOnInsert = (f: Listener) => this.listeners.insert.delete(f);
  onDelete = (f: Listener) => this.listeners.delete.add(f);
  removeOnDelete = (f: Listener) => this.listeners.delete.delete(f);
  onUpdate = (f: Listener) => this.listeners.update.add(f);
  removeOnUpdate = (f: Listener) => this.listeners.update.delete(f);
}

export type ReducerCall = (name: string, args: Record<string, unknown>) => void;

export class LocalConnection {
  readonly isActive = true;
  readonly identity = new Identity(1n);
  readonly token = undefined;
  readonly connectionId = ConnectionId.random();
  onReducer: ReducerCall = () => {};

  private tables = new Map<string, LocalRows>();
  private events = 0;

  private table(name: string): LocalRows {
    let t = this.tables.get(name);
    if (!t) this.tables.set(name, (t = new LocalRows()));
    return t;
  }

  readonly db = new Proxy({}, { get: (_, name) => this.table(String(name)) });
  readonly reducers = new Proxy({}, {
    get: (_, name) => async (args: Record<string, unknown>) => this.onReducer(String(name), args),
  });

  subscriptionBuilder() {
    let applied = () => {};
    const builder = {
      onApplied(f: () => void) { applied = f; return builder; },
      onError() { return builder; },
      subscribe() {
        let live = true;
        queueMicrotask(() => { if (live) applied(); });
        return { unsubscribe() { live = false; } };
      },
    };
    return builder;
  }

  disconnect() {}
  removeOnConnect() {}
  removeOnAutomaticReconnect() {}
  removeOnDisconnect() {}
  removeOnConnectError() {}

  /** Replace the rows of these tables, as one server transaction. Unchanged rows keep their identity. */
  commit(next: Record<string, object[]>) {
    const ctx = { event: { id: String(++this.events) } };
    const changes: (() => void)[] = [];
    for (const [name, rows] of Object.entries(next)) {
      const t = this.table(name);
      const old = new Map(t.rows.map((r) => [keyOf(r), r]));
      t.rows = (rows as Row[]).map((row) => {
        const was = old.get(keyOf(row));
        old.delete(keyOf(row));
        if (was && sameRow(was, row)) return was;
        changes.push(() => (was
          ? t.listeners.update.forEach((f) => f(ctx, was, row))
          : t.listeners.insert.forEach((f) => f(ctx, row))));
        return row;
      });
      for (const gone of old.values()) changes.push(() => t.listeners.delete.forEach((f) => f(ctx, gone)));
    }
    changes.forEach((tell) => tell());
  }

  /** What SpacetimeProvider asks for. `key` keeps two games apart. */
  builder(key: string): DbConnectionBuilder {
    const b: Record<string, unknown> = {
      getUri: () => 'local',
      getModuleName: () => key,
      build: () => this,
    };
    for (const name of ['withAutomaticReconnect', 'withToken', 'onConnect', 'onAutomaticReconnect', 'onDisconnect', 'onConnectError']) {
      b[name] = () => b;
    }
    return b as unknown as DbConnectionBuilder;
  }
}
