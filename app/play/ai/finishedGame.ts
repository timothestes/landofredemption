/** What happens once when a game ends: the page is told, and the game is kept to learn from. */

import type { FinishedGame } from '@/lib/aiGames/replay';
import type { Player } from '@/lib/battleRules/engine';
import type { GameState } from '@/lib/battleRules/game';

const told = new Set<string>();

export function finishGame(game: Pick<FinishedGame, 'id' | 'deck' | 'level' | 'seed'>, s: GameState, me: Player) {
  if (told.has(game.id)) return;
  told.add(game.id);
  window.dispatchEvent(new CustomEvent('ai-game-over', { detail: { id: game.id, won: s.game.winner === me } }));
  // A game saved before moves were noted cannot be played again.
  if (!s.game.moves) return;
  const conceded = s.log.at(-1) === `${s.names[me]} concedes.`;
  const body: FinishedGame = { ...game, moves: s.game.moves, conceded };
  // Goes on when the tab closes. The player loses nothing if it fails.
  fetch('/api/ai-games', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
}
