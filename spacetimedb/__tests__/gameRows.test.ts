import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deleteGameRows } from '../src/gameRows';

// schema.ts cannot be imported under node, so the tables are read from its
// text: each table's columns, primary key and index accessors. The in-memory
// db below is built from that, which means deleteGameRows is run against the
// real accessor names, and a table added later is picked up here by itself.
interface TableSpec {
  name: string;
  columns: string[];
  pk: string;
  indexes: { accessor: string; column: string }[];
}

function readSchema(): TableSpec[] {
  const src = readFileSync(fileURLToPath(new URL('../src/schema.ts', import.meta.url)), 'utf8');
  const starts = [...src.matchAll(/^export const (\w+) = table\(/gm)];
  const end = src.indexOf('const spacetimedb = schema(');
  return starts.map((m, i) => {
    const block = src.slice(m.index!, i + 1 < starts.length ? starts[i + 1].index! : end);
    const columns = [...block.matchAll(/^\s+(\w+): t\.\w+\(/gm)].map((c) => c[1]);
    const pk = block.match(/^\s+(\w+): t\.\w+\(\)\.primaryKey\(\)/m)?.[1];
    if (!pk) throw new Error(`no primary key found for ${m[1]}`);
    const indexes = [...block.matchAll(/accessor: '(\w+)'[^}]*columns: \['(\w+)'\]/g)].map((x) => ({
      accessor: x[1],
      column: x[2],
    }));
    return { name: m[1], columns, pk, indexes };
  });
}

// A stand-in for ctx.db with the parts deleteGameRows uses. filter() walks the
// live rows the way an index iterator does, so deleting while iterating
// without copying first would skip rows here too.
function fakeDb(specs: TableSpec[]) {
  const db: Record<string, any> = {};
  for (const spec of specs) {
    const rows: any[] = [];
    const table: any = { rows };
    table[spec.pk] = {
      find: (value: unknown) => rows.find((r) => r[spec.pk] === value) ?? null,
      delete: (value: unknown) => {
        const at = rows.findIndex((r) => r[spec.pk] === value);
        if (at === -1) return false;
        rows.splice(at, 1);
        return true;
      },
    };
    for (const index of spec.indexes) {
      table[index.accessor] = {
        *filter(value: unknown) {
          for (let i = 0; i < rows.length; i++) {
            if (rows[i][index.column] === value) yield rows[i];
          }
        },
      };
    }
    db[spec.name] = table;
  }
  return db;
}

const specs = readSchema();
const byName = (name: string) => specs.find((s) => s.name === name)!;
const gameTables = specs.filter((s) => s.columns.includes('gameId'));

// Rows for one game in every table that can hold any: two per table, or the
// one a gameId-keyed table allows, plus the rows that hang off a card or a
// spectator request instead of naming the game.
let nextId = 100n;
function seedGame(db: Record<string, any>, gameId: bigint) {
  db.Game.rows.push({ id: gameId });
  const owned: Record<string, bigint[]> = { CardCounter: [], SpectatorHandRequestExpiry: [] };
  for (const spec of gameTables) {
    const count = spec.pk === 'gameId' ? 1 : 2;
    owned[spec.name] = [];
    for (let i = 0; i < count; i++) {
      const row: any = { gameId };
      if (spec.pk !== 'gameId') row[spec.pk] = nextId++;
      db[spec.name].rows.push(row);
      owned[spec.name].push(row[spec.pk]);
    }
  }
  // A DisconnectTimeout is found through its player, as in the module.
  db.DisconnectTimeout.rows
    .filter((r: any) => r.gameId === gameId)
    .forEach((r: any, i: number) => { r.playerId = owned.Player[i]; });
  for (const cardId of owned.CardInstance) {
    for (let i = 0; i < 2; i++) {
      const id = nextId++;
      db.CardCounter.rows.push({ id, cardInstanceId: cardId });
      owned.CardCounter.push(id);
    }
  }
  for (const requestId of owned.SpectatorHandRequest) {
    const scheduledId = nextId++;
    db.SpectatorHandRequestExpiry.rows.push({ scheduledId, requestId });
    owned.SpectatorHandRequestExpiry.push(scheduledId);
  }
  return owned;
}

const remaining = (db: Record<string, any>, name: string, ids: bigint[]) =>
  db[name].rows.filter((r: any) => ids.includes(r[byName(name).pk])).length;

describe('reading schema.ts', () => {
  it('finds the tables, including the solo and lesson markers', () => {
    expect(specs.length).toBeGreaterThanOrEqual(26);
    const names = gameTables.map((s) => s.name);
    for (const name of ['Player', 'CardInstance', 'GameAction', 'SoloGame', 'LessonGame', 'TurnStop', 'Emote']) {
      expect(names).toContain(name);
    }
    expect(byName('LessonGame')).toMatchObject({ pk: 'gameId', columns: ['gameId', 'learnerSeat', 'lessonId'] });
  });
});

describe('deleteGameRows', () => {
  it('leaves no row of the game behind, in any table', () => {
    const db = fakeDb(specs);
    const owned = seedGame(db, 1n);
    seedGame(db, 2n);

    deleteGameRows(db, 1n);

    expect(db.Game.rows.map((r: any) => r.id)).toEqual([2n]);
    // Every table with a gameId column — so a table added to the schema later
    // fails here until deleteGameRows clears it.
    for (const spec of gameTables) {
      expect(db[spec.name].rows.filter((r: any) => r.gameId === 1n), spec.name).toEqual([]);
    }
    for (const name of Object.keys(owned)) {
      expect(remaining(db, name, owned[name]), name).toBe(0);
    }
  });

  it("leaves every other game's rows alone", () => {
    const db = fakeDb(specs);
    seedGame(db, 1n);
    const kept = seedGame(db, 2n);
    const before = Object.fromEntries(specs.map((s) => [s.name, db[s.name].rows.length]));

    deleteGameRows(db, 1n);

    for (const name of Object.keys(kept)) {
      expect(remaining(db, name, kept[name]), name).toBe(kept[name].length);
    }
    // Tables that hold nothing for a game (ForgeConfig, CleanupSchedule…) are untouched.
    for (const spec of specs) {
      if (spec.name === 'Game' || kept[spec.name]) continue;
      expect(db[spec.name].rows.length, spec.name).toBe(before[spec.name]);
    }
  });

  it('deletes a game that has only its Game and Player rows', () => {
    const db = fakeDb(specs);
    db.Game.rows.push({ id: 5n });
    db.Player.rows.push({ id: 50n, gameId: 5n }, { id: 51n, gameId: 5n });

    deleteGameRows(db, 5n);

    expect(db.Game.rows).toEqual([]);
    expect(db.Player.rows).toEqual([]);
  });

  it('is a no-op for a game that is already gone', () => {
    const db = fakeDb(specs);
    const kept = seedGame(db, 2n);
    deleteGameRows(db, 1n);
    for (const name of Object.keys(kept)) {
      expect(remaining(db, name, kept[name]), name).toBe(kept[name].length);
    }
  });
});
