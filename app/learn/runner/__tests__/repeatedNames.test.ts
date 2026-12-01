import { describe, expect, it } from 'vitest';
import { SOUL_TOKEN_NAME, baseName, numberRepeatedNames } from '../repeatedNames';

const row = (id: string, homeSeat: 0 | 1, name: string) => ({ id, homeSeat, name });

describe('cards that share a name', () => {
  it('are numbered in the order they were made, the first keeping the plain name', () => {
    const named = numberRepeatedNames([row('9003', 1, 'X'), row('9001', 1, 'X'), row('9002', 1, 'X')]);
    expect(named.map((c) => [c.id, c.name])).toEqual([
      ['9003', 'X #3'],
      ['9001', 'X'],
      ['9002', 'X #2'],
    ]);
  });

  it('leave a name nobody else has as it is', () => {
    expect(numberRepeatedNames([row('5', 0, 'Samuel'), row('6', 1, 'Samuel')]).map((c) => c.name)).toEqual(['Samuel', 'Samuel']);
  });

  it('are numbered for each seat on its own', () => {
    const named = numberRepeatedNames([row('10', 0, 'X'), row('11', 1, 'X'), row('12', 0, 'X'), row('13', 1, 'X')]);
    expect(named.map((c) => c.name)).toEqual(['X', 'X', 'X #2', 'X #2']);
  });

  it('keep every other field of the row', () => {
    const named = numberRepeatedNames([{ ...row('1', 0, 'X'), zone: 'deck' }, { ...row('2', 0, 'X'), zone: 'hand' }]);
    expect(named[1]).toEqual({ id: '2', homeSeat: 0, name: 'X #2', zone: 'hand' });
  });
});

describe('a card name with its number taken off', () => {
  it('is the name the table gives every copy', () => {
    expect(baseName(`${SOUL_TOKEN_NAME} #3`)).toBe(SOUL_TOKEN_NAME);
    expect(baseName(SOUL_TOKEN_NAME)).toBe(SOUL_TOKEN_NAME);
    expect(baseName('Lost Soul "Hungry" [Luke 15:16]')).toBe('Lost Soul "Hungry" [Luke 15:16]');
  });

  it('names the token the game server makes', () => {
    expect(SOUL_TOKEN_NAME).toBe('Lost Soul Token "Harvest" [John 4:35]');
  });
});
