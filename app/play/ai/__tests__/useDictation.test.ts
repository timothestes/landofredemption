import { expect, it } from 'vitest';
import { withSpeech } from '../useDictation';

it('adds what was said to what was written', () => {
  expect(withSpeech('', 'the card vanished')).toBe('the card vanished');
  expect(withSpeech('Turn 4. ', ' the card vanished ')).toBe('Turn 4. the card vanished');
  expect(withSpeech('Turn 4.', '')).toBe('Turn 4.');
});
