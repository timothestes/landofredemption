import { describe, it, expect } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';

// A two-sided Hero (two stat lines, type plain "Hero") prints "Meek (has no
// special ability)" on its bottom half. Its text reads "TOP: … BOTTOM: Meek",
// after any STAR: clause, the way the LoC lineage Heroes and GoC disciples do.
// Its brigade is "Top (Bottom)" ("White (Clay)"), so the single-brigade rule
// can read each side; a bare "White/Clay" reads as one multi-brigade card.
// Twelve GoC Heroes arrived from Lackey with neither; catalog overrides fixed
// them on 2026-12-13.
describe('two-sided meek Heroes', () => {
  const meekHeroes = CARDS.filter(
    (c) => c.type === 'Hero' && (/\(/.test(c.strength) || /\(/.test(c.toughness)),
  );

  it('finds them', () => {
    expect(meekHeroes.length).toBeGreaterThanOrEqual(82);
  });

  it.each(meekHeroes.map((c) => [`${c.name} [${c.set}]`, c.specialAbility]))(
    '%s reads TOP: … BOTTOM: Meek',
    (_label, text) => {
      expect(text).toMatch(/\bTOP:/);
      expect(text).toMatch(/BOTTOM: Meek$/);
      expect(text).not.toMatch(/(^|\s)H:/);
    },
  );

  it.each(meekHeroes.map((c) => [`${c.name} [${c.set}]`, c.brigade]))(
    '%s splits its brigade by side',
    (_label, brigade) => {
      // One brigade on both sides ("Red") needs no split.
      if (brigade.includes('/')) expect(brigade).toMatch(/^[^()]+ \([^()]+\)$/);
    },
  );
});
