import { PHASE_ORDER, type GamePhase } from '../types/gameCard';

// Pure decision logic extracted from useGameHotkeys so it can be unit-tested
// without a DOM. Undo is not turn-gated: a player blocks, and makes mistakes,
// on the other player's turn too. It never runs on held-key autorepeat.

export function shouldRunUndo(args: { repeat: boolean }): boolean {
  return !args.repeat;
}

/**
 * What Enter does on your own turn in an online game: the next phase, or a word
 * about what to click instead. A key pressed by accident never ends the turn, or
 * a battle that is still going on.
 */
export function enterKeyMove(phase: string, battleState: string): { phase: GamePhase } | { say: string } {
  if (battleState !== '') return { say: 'Finish the battle first' };
  const next = PHASE_ORDER[PHASE_ORDER.indexOf(phase as GamePhase) + 1];
  return next ? { phase: next } : { say: 'Click End Turn to end your turn' };
}
