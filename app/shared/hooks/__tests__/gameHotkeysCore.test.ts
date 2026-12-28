import { describe, it, expect } from 'vitest';
import { enterKeyMove, shouldRunUndo } from '../gameHotkeysCore';

describe('shouldRunUndo', () => {
  it('runs on a press, on either turn', () => {
    expect(shouldRunUndo({ repeat: false })).toBe(true);
  });
  it('does not run while the key is held', () => {
    expect(shouldRunUndo({ repeat: true })).toBe(false);
  });
});

describe('enterKeyMove', () => {
  it('goes one phase on', () => {
    expect(enterKeyMove('draw', '')).toEqual({ phase: 'upkeep' });
    expect(enterKeyMove('preparation', '')).toEqual({ phase: 'battle' });
    expect(enterKeyMove('battle', '')).toEqual({ phase: 'discard' });
  });
  it('never ends the turn', () => {
    expect(enterKeyMove('discard', '')).toEqual({ say: 'Click End Turn to end your turn' });
  });
  it('never leaves a battle that is still going on', () => {
    expect(enterKeyMove('battle', 'active')).toEqual({ say: 'Finish the battle first' });
    expect(enterKeyMove('battle', 'awaiting-soul')).toEqual({ say: 'Finish the battle first' });
  });
});
