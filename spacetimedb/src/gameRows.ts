// Deleting a game outright: the Game row and every row that belongs to it.
// Takes ctx.db and nothing else — no spacetimedb imports — so it can be run
// against an in-memory stand-in built from schema.ts (see gameRows.test.ts,
// which also fails when a new table with a gameId column is not cleared here).

export function deleteGameRows(db: any, gameId: bigint): void {
  for (const card of [...db.CardInstance.card_instance_game_id.filter(gameId)]) {
    for (const counter of [...db.CardCounter.card_counter_card_instance_id.filter(card.id)]) {
      db.CardCounter.id.delete(counter.id);
    }
    db.CardInstance.id.delete(card.id);
  }
  for (const action of [...db.GameAction.game_action_game_id.filter(gameId)]) {
    db.GameAction.id.delete(action.id);
  }
  for (const draw of [...db.CardDraw.card_draw_game_id.filter(gameId)]) {
    db.CardDraw.id.delete(draw.id);
  }
  for (const msg of [...db.ChatMessage.chat_message_game_id.filter(gameId)]) {
    db.ChatMessage.id.delete(msg.id);
  }
  for (const emote of [...db.Emote.emote_game_id.filter(gameId)]) {
    db.Emote.id.delete(emote.id);
  }
  for (const spec of [...db.Spectator.spectator_game_id.filter(gameId)]) {
    db.Spectator.id.delete(spec.id);
  }
  for (const ban of [...db.SpectatorBan.spectator_ban_game_id.filter(gameId)]) {
    db.SpectatorBan.id.delete(ban.id);
  }
  for (const req of [...db.SpectatorHandRequest.spectator_hand_request_game_id.filter(gameId)]) {
    for (const expiry of [...db.SpectatorHandRequestExpiry.spectator_hand_request_expiry_request_id.filter(req.id)]) {
      db.SpectatorHandRequestExpiry.scheduledId.delete(expiry.scheduledId);
    }
    db.SpectatorHandRequest.id.delete(req.id);
  }
  for (const req of [...db.ZoneSearchRequest.zone_search_request_game_id.filter(gameId)]) {
    db.ZoneSearchRequest.id.delete(req.id);
  }
  for (const player of [...db.Player.player_game_id.filter(gameId)]) {
    for (const timeout of [...db.DisconnectTimeout.disconnect_timeout_player_id.filter(player.id)]) {
      db.DisconnectTimeout.scheduledId.delete(timeout.scheduledId);
    }
    db.Player.id.delete(player.id);
  }

  for (const row of [...db.PlayerConnection.player_connection_game_id.filter(gameId)]) {
    db.PlayerConnection.id.delete(row.id);
  }
  for (const entry of [...db.UndoEntry.undo_entry_game_id.filter(gameId)]) {
    db.UndoEntry.id.delete(entry.id);
  }
  for (const status of [...db.UndoStatus.undo_status_game_id.filter(gameId)]) {
    db.UndoStatus.id.delete(status.id);
  }

  // Timers that would otherwise fire for a game that is gone.
  for (const timeout of [...db.ChooseFirstTimeout.choose_first_timeout_game_id.filter(gameId)]) {
    db.ChooseFirstTimeout.scheduledId.delete(timeout.scheduledId);
  }
  for (const timeout of [...db.RevealTimeout.reveal_timeout_game_id.filter(gameId)]) {
    db.RevealTimeout.scheduledId.delete(timeout.scheduledId);
  }
  for (const timeout of [...db.PregameIdleTimeout.pregame_idle_timeout_game_id.filter(gameId)]) {
    db.PregameIdleTimeout.scheduledId.delete(timeout.scheduledId);
  }
  for (const timeout of [...db.HandRevealTimeout.hand_reveal_timeout_game_id.filter(gameId)]) {
    db.HandRevealTimeout.scheduledId.delete(timeout.scheduledId);
  }
  for (const timeout of [...db.StopHoldTimeout.stop_hold_timeout_game_id.filter(gameId)]) {
    db.StopHoldTimeout.scheduledId.delete(timeout.scheduledId);
  }

  for (const star of [...db.PregameStar.pregame_star_game_id.filter(gameId)]) {
    db.PregameStar.id.delete(star.id);
  }
  // One row per game, keyed by gameId. Deleting a missing key is a no-op.
  db.PregameState.gameId.delete(gameId);
  db.TurnStop.gameId.delete(gameId);
  db.ForgeGame.gameId.delete(gameId);
  db.SoloGame.gameId.delete(gameId);
  db.LessonGame.gameId.delete(gameId);

  db.Game.id.delete(gameId);
}
