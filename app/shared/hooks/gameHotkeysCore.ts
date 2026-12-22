// Pure decision logic extracted from useGameHotkeys so it can be unit-tested
// without a DOM. Undo is not turn-gated: a player blocks, and makes mistakes,
// on the other player's turn too. It never runs on held-key autorepeat.

export function shouldRunUndo(args: { repeat: boolean }): boolean {
  return !args.repeat;
}
