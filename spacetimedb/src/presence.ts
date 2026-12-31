// Which connections a player has open on their game's page. One player can have
// several: after a reload the old one may close last, and a second tab is one
// more. So a connection closing means the player is gone only when no other is
// left. Takes ctx.db and no spacetimedb imports, like gameRows.ts, so it can be
// tested against an in-memory stand-in.

export const LOBBY_GRACE_MICROS = 30_000_000n; // waiting and pregame
export const PLAYING_GRACE_MICROS = 300_000_000n; // a game in play

type ConnectionId = { toHexString(): string };

/** Notes that this connection is on the player's game page. */
export function addConnection(db: any, player: { id: bigint; gameId: bigint }, connectionId: ConnectionId | null): void {
  if (!connectionId) return;
  const hex = connectionId.toHexString();
  for (const row of db.PlayerConnection.player_connection_player_id.filter(player.id)) {
    if (row.connectionId === hex) return;
  }
  db.PlayerConnection.insert({ id: 0n, gameId: player.gameId, playerId: player.id, connectionId: hex });
}

/**
 * Forgets a closed connection. True when the player has no other one open. That
 * includes a player with none on record, so a game that was already being
 * played when this table was added still notices a player who leaves.
 */
export function removeConnection(db: any, playerId: bigint, connectionId: ConnectionId | null): boolean {
  const hex = connectionId?.toHexString();
  let others = false;
  for (const row of [...db.PlayerConnection.player_connection_player_id.filter(playerId)]) {
    if (row.connectionId === hex) db.PlayerConnection.id.delete(row.id);
    else others = true;
  }
  return !others;
}

/** Forgets them all: the player left on purpose. */
export function clearConnections(db: any, playerId: bigint): void {
  for (const row of [...db.PlayerConnection.player_connection_player_id.filter(playerId)]) {
    db.PlayerConnection.id.delete(row.id);
  }
}
