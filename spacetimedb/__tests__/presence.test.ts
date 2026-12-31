import { describe, it, expect } from 'vitest';
import { addConnection, removeConnection, clearConnections } from '../src/presence';

const conn = (hex: string) => ({ toHexString: () => hex });
const bob = { id: 7n, gameId: 1n };

function fakeDb() {
  const rows: any[] = [];
  let next = 1n;
  return {
    PlayerConnection: {
      rows,
      insert: (row: any) => rows.push({ ...row, id: next++ }),
      id: { delete: (id: bigint) => rows.splice(rows.findIndex((r) => r.id === id), 1) },
      player_connection_player_id: { filter: (playerId: bigint) => rows.filter((r) => r.playerId === playerId) },
    },
  };
}

describe('presence', () => {
  it('keeps a player whose old connection closes after a reload', () => {
    const db = fakeDb();
    addConnection(db, bob, conn('old'));
    addConnection(db, bob, conn('new'));
    expect(removeConnection(db, bob.id, conn('old'))).toBe(false);
    expect(removeConnection(db, bob.id, conn('new'))).toBe(true);
  });

  it('keeps a player who closes a tab on another page', () => {
    const db = fakeDb();
    addConnection(db, bob, conn('game'));
    expect(removeConnection(db, bob.id, conn('lobby'))).toBe(false);
  });

  it('counts a connection once, however often it registers', () => {
    const db = fakeDb();
    addConnection(db, bob, conn('game'));
    addConnection(db, bob, conn('game'));
    expect(removeConnection(db, bob.id, conn('game'))).toBe(true);
    expect(db.PlayerConnection.rows).toEqual([]);
  });

  it('lets go of a player with nothing on record, or who left on purpose', () => {
    const db = fakeDb();
    expect(removeConnection(db, bob.id, conn('game'))).toBe(true);
    addConnection(db, bob, conn('game'));
    addConnection(db, bob, conn('second tab'));
    clearConnections(db, bob.id);
    expect(removeConnection(db, bob.id, conn('game'))).toBe(true);
  });
});
