/** A game against the computer, played again from what it takes to repeat it. */

import { createGame, playGame, soulsRescuedBy, type GameState } from '@/lib/battleRules/game';

export interface FinishedGame {
  id: string;
  /** The person's deck, in seat 0. */
  deck: 'K' | 'L';
  level: 'easy' | 'normal';
  seed: number;
  /** Which option was taken at every decision, both players'. */
  moves: number[];
  conceded: boolean;
}

export const newGame = (deck: 'K' | 'L', seed: number): GameState => createGame({ decks: deck === 'K' ? ['K', 'L'] : ['L', 'K'], seed });

/** Far more choices than any game has. */
const MOST_MOVES = 5000;

const isWhole = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;

/** What a browser sent, or null if it is not a finished game. */
export function readFinishedGame(body: unknown): FinishedGame | null {
  const g = body as FinishedGame | null;
  if (!g || typeof g !== 'object') return null;
  if (typeof g.id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(g.id)) return null;
  if ((g.deck !== 'K' && g.deck !== 'L') || (g.level !== 'easy' && g.level !== 'normal') || typeof g.conceded !== 'boolean') return null;
  if (!isWhole(g.seed) || !Array.isArray(g.moves) || g.moves.length > MOST_MOVES || !g.moves.every(isWhole)) return null;
  return { id: g.id, deck: g.deck, level: g.level, seed: g.seed, moves: g.moves, conceded: g.conceded };
}

/** How the game went, or null when these moves do not lead to the end of one. */
export function replay({ deck, seed, moves, conceded }: FinishedGame) {
  let s = newGame(deck, seed);
  for (const i of moves) {
    if (!s.decision?.options[i]) return null;
    s = playGame(s, i);
  }
  if ((s.game.stage === 'over') === conceded) return null;
  const winner = conceded || s.game.winner === 1 ? 'computer' : s.game.winner === 0 ? 'person' : 'tie';
  return { winner, souls: soulsRescuedBy(s, 0), computer_souls: soulsRescuedBy(s, 1), turns: s.game.turn, log: s.log } as const;
}
