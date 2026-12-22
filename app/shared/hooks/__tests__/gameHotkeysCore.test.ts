import { describe, it, expect } from 'vitest';
import { shouldRunUndo } from '../gameHotkeysCore';

describe('shouldRunUndo', () => {
  it('runs on a press, on either turn', () => {
    expect(shouldRunUndo({ repeat: false })).toBe(true);
  });
  it('does not run while the key is held', () => {
    expect(shouldRunUndo({ repeat: true })).toBe(false);
  });
});
