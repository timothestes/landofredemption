import { describe, it, expect } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { matchDetection } from '../match';
import type { ScanDetection } from '../schema';
import { printedAbility } from '../printedAbility';
import printed from '../printedAbilities.json';

const det = (p: Partial<ScanDetection>): ScanDetection => ({ title: null, reference: null, nickname: null, abilityStart: null, abilityEnd: null, type: 'unknown', brigade: null, strength: null, toughness: null, identifier: null, printNumber: null, rarityCode: null, promoText: null, illustrator: null, copyrightYear: null, grid: { row: 1, col: 1 }, orientation: 'upright', confidence: 'high', ...p });
const card = (name: string, set: string) => CARDS.find(c => c.name === name && c.set === set)!;

describe('printedAbility', () => {
  it('gives the printed text for a printing whose catalog text carries errata', () => {
    const leprosy = card('Leprosy', 'War');
    expect(leprosy.specialAbility).not.toBe(printedAbility(leprosy));
    expect(printedAbility(leprosy)).toMatch(/^Selected Hero decreases 0\/2 per turn/);
  });

  it('gives the catalog text for a printing without errata', () => {
    const c = CARDS.find(x => x.specialAbility && !(`${x.name}|${x.set}` in printed))!;
    expect(printedAbility(c)).toBe(c.specialAbility);
  });

  it('names only printings that exist, each with text that differs from the catalog', () => {
    const bad = Object.entries(printed as Record<string, string>).filter(([key, text]) => {
      const c = CARDS.find(x => `${x.name}|${x.set}` === key);
      return !c || c.specialAbility === text;
    });
    expect(bad.map(([key]) => key)).toEqual([]);
  });

  it('lets the scanner tell the two Endless Treasures prints apart by the printed "or draw 2"', () => {
    const banned = card('Endless Treasures (Banned)', 'PoC [Ban]');
    const errata = card('Endless Treasures (Errata)', 'PoC');
    expect(banned.specialAbility).toBe(errata.specialAbility);
    expect(matchDetection(det({ title: 'Endless Treasures', abilityEnd: 'from discard pile or draw 2.' }), {}).chosen?.set).toBe('PoC [Ban]');
    expect(matchDetection(det({ title: 'Endless Treasures', abilityEnd: 'an evil weapon from discard pile.' }), {}).chosen?.set).toBe('PoC');
  });
});
