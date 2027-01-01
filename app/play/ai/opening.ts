/** The deal a game starts from. */

import { newGame } from '@/lib/aiGames/replay';
import { playGame, type GameState } from '@/lib/battleRules/game';
import type { Level } from './savedGame';

/** Whether the person's opening Lost Souls ask them nothing, whoever goes first. */
export function opensQuietly(rolled: GameState): boolean {
  return rolled.decision!.options.every((_, first) => {
    let s = playGame(rolled, first);
    while (s.decision && s.game.stage === 'draw') {
      if (s.decision.player === 0) return false;
      // What the computer takes or leaves here asks the person nothing.
      s = playGame(s, s.decision.options.length - 1);
    }
    return true;
  });
}

/** On Easy a game does not open with questions: a new player has not seen a card yet. About half of all deals will do. */
export function newSeed(deck: 'K' | 'L', level: Level): number {
  for (;;) {
    const seed = Math.floor(Math.random() * 2 ** 31);
    if (level !== 'easy' || opensQuietly(newGame(deck, seed))) return seed;
  }
}
