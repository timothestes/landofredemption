import { describe, expect, it } from 'vitest';
import { takeNewFoils } from '../foilEntranceCore';

const card = (id: bigint, cardImgFile: string, isFlipped = false) => ({ id, cardImgFile, isFlipped });

describe('takeNewFoils', () => {
  it('returns a foil the first time only, even after it leaves and comes back', () => {
    const seen = new Set<string>();
    const foil = card(1n, 'A.jpg#foil');
    expect(takeNewFoils([foil], seen)).toEqual(['1']);
    expect(takeNewFoils([foil], seen)).toEqual([]);
    expect(takeNewFoils([], seen)).toEqual([]);
    expect(takeNewFoils([foil], seen)).toEqual([]);
  });

  it('treats each copy on its own and ignores regular cards', () => {
    const seen = new Set<string>();
    takeNewFoils([card(1n, 'A.jpg#foil')], seen);
    expect(takeNewFoils([card(1n, 'A.jpg#foil'), card(2n, 'A.jpg#foil'), card(3n, 'A.jpg')], seen)).toEqual(['2']);
  });

  it('waits for a face-down foil to be turned up', () => {
    const seen = new Set<string>();
    expect(takeNewFoils([card(1n, 'A.jpg#foil', true)], seen)).toEqual([]);
    expect(takeNewFoils([card(1n, 'A.jpg#foil')], seen)).toEqual(['1']);
  });
});
