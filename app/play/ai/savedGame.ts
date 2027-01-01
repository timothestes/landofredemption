/** The game in progress, kept in this browser so a reload or a closed tab does not lose it. */

import type { Table } from './offers';

/** Easy goes by first glances and makes mistakes. Normal thinks ahead. */
export type Level = 'easy' | 'normal';

/** `id` names the game in the record of finished games. A game saved before there was one has none. */
export interface SavedGame { id?: string; deck: 'K' | 'L'; seed: number; level: Level; table: Table }

/** Raise it when the shape of a game changes: an older game is then forgotten, not misread. */
const KEY = 'lor-ai-game-4';

export function saveGame(game: SavedGame) {
  try {
    if (game.table.state.game.stage === 'over') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(game));
  } catch {
    // Storage can be full or switched off: the game goes on without it.
  }
}

/** Lost Souls rescued so far: the person's, then the computer's. */
export function savedScore({ table }: SavedGame): [number, number] {
  const rescued = (side: number) => table.state.cards.filter((c) => c.zone === 'redeemed' && c.side === side).length;
  return [rescued(0), rescued(1)];
}

export function loadGame(): SavedGame | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}
