import { describe, it, expect } from 'vitest';
import { planCard, listImportableSets, normalizeLedgerRow, disambiguatedTitles, type PlanContext, type LedgerRow } from './importSet';
import { CARDS } from '@/lib/cards/generated/cardData';
import { nameQualifier } from './productFromCard';

const rr2Card = CARDS.find(c => c.set === 'RR2')!; // any Roots 2 card

function ctx(overrides: Partial<PlanContext> = {}): PlanContext {
  return { aliasMap: new Map([['RR2', 'Roots 2']]), ledger: new Map(), existingHandles: new Set(), existingTitles: new Set(), ...overrides };
}

describe('planCard', () => {
  it('plans create for an unknown card', () => {
    const plan = planCard(rr2Card, ctx());
    expect(plan.plannedAction).toBe('create');
    expect(plan.cardKey).toBe(`${rr2Card.name}|${rr2Card.set}|${rr2Card.imgFile}`);
    expect(plan.title.endsWith('(Roots 2)')).toBe(true);
    expect(plan.warnings).not.toContain('no-price'); // suppressed at plan time
  });

  it('plans update when the ledger has a product id', () => {
    const key = `${rr2Card.name}|${rr2Card.set}|${rr2Card.imgFile}`;
    const row: LedgerRow = { card_key: key, set_code: 'RR2', shopify_product_id: 'gid://shopify/Product/9', shopify_variant_id: null, handle: 'x', status: 'created', media_attached: true, error: null };
    const plan = planCard(rr2Card, ctx({ ledger: new Map([[key, row]]) }));
    expect(plan.plannedAction).toBe('update');
  });

  it('plans skip-existing on handle collision with the store mirror', () => {
    const first = planCard(rr2Card, ctx());
    const plan = planCard(rr2Card, ctx({ existingHandles: new Set([first.handle]) }));
    expect(plan.plannedAction).toBe('skip-existing');
  });

  it('plans create (not update) when the ledger row is mock-poisoned', () => {
    const key = `${rr2Card.name}|${rr2Card.set}|${rr2Card.imgFile}`;
    const mockRow: LedgerRow = {
      card_key: key,
      set_code: 'RR2',
      shopify_product_id: 'gid://shopify/Product/mock-some-handle',
      shopify_variant_id: 'gid://shopify/ProductVariant/mock-some-handle',
      handle: 'some-handle',
      status: 'created',
      media_attached: true,
      error: null,
    };
    // Mirrors what buildPlanContext does: normalize every loaded ledger row.
    const ledger = new Map([[key, normalizeLedgerRow(mockRow)]]);
    const plan = planCard(rr2Card, ctx({ ledger }));
    expect(plan.plannedAction).toBe('create');
  });
});

describe('disambiguatedTitles', () => {
  const eot = (name: string) => ({ ...rr2Card, name, set: 'EoT', imgFile: `${name.replace(/ /g, '_')}_(EoT)` });
  const keyOf = (c: { name: string; set: string; imgFile: string }) => `${c.name}|${c.set}|${c.imgFile}`;
  const aliases = new Map([['EoT', 'EoT']]);

  it('titles cards that share a name inside one set by their [..] qualifier, YTG-style', () => {
    const cards = [
      eot('Vultures [1 Bird]'),
      eot('Vultures [3 Birds]'),
      eot('The Depraved [Gray - EoT]'),
      eot('The Depraved [Pale Green - EoT]'),
    ];
    const titles = disambiguatedTitles(cards, aliases);
    expect(cards.map((c) => titles.get(keyOf(c)))).toEqual([
      'Vultures (1 Bird) (EoT)',
      'Vultures (3 Birds) (EoT)',
      'The Depraved (Gray) (EoT)',
      'The Depraved (Pale Green) (EoT)',
    ]);
  });

  it('leaves a card alone when no other card in the set shares its title', () => {
    const titles = disambiguatedTitles([eot('The False Prophet [EoT]'), eot('Vultures [1 Bird]')], aliases);
    expect(titles.size).toBe(0);
  });

  it('changes no Roots 2 title (already imported; a rename would hit live products)', () => {
    const rr2 = CARDS.filter((c) => c.set === 'RR2');
    expect(disambiguatedTitles(rr2, new Map([['RR2', 'Roots 2']])).size).toBe(0);
  });

  it('planCard uses the disambiguated title and handle', () => {
    const card = eot('Vultures [3 Birds]');
    const plan = planCard(card, ctx({
      aliasMap: aliases,
      existingHandles: new Set(['vultures-eot']),
      titleOverrides: new Map([[keyOf(card), 'Vultures (3 Birds) (EoT)']]),
    }));
    expect(plan.title).toBe('Vultures (3 Birds) (EoT)');
    expect(plan.handle).toBe('vultures-3-birds-eot');
    expect(plan.plannedAction).toBe('create');
  });
});

describe('import titles across the committed catalog', () => {
  // Titled the way buildPlanContext does it. No set aliases: a title ends in
  // the card's set code, as it does for any set without a set_aliases row
  // (End of Times has none), and an alias is the same for a whole set.
  const sets = [...new Set(CARDS.map((c) => c.set))];
  const cardsOf = (set: string) => CARDS.filter((c) => c.set === set);
  const titlesOf = (set: string) => {
    const cards = cardsOf(set);
    const c = ctx({ aliasMap: new Map(), titleOverrides: disambiguatedTitles(cards, new Map()) });
    return cards.map((card) => planCard(card, c).title);
  };

  // The rule before nested brackets were handled, frozen: a trailing (..) or
  // [..] was stripped only when it held no ")" or "]".
  const oldBase = (name: string) => name.replace(/\s*[([][^)\]]*[)\]]\s*$/, '').trim();
  const oldTitlesOf = (set: string) => {
    const cards = cardsOf(set);
    const plain = cards.map((c) => `${oldBase(c.name)} (${c.set})`);
    const count = new Map<string, number>();
    for (const t of plain) count.set(t, (count.get(t) ?? 0) + 1);
    return cards.map((c, i) => {
      const q = nameQualifier(c.name, c.set);
      return count.get(plain[i])! > 1 && q ? `${oldBase(c.name)} (${q}) (${c.set})` : plain[i];
    });
  };

  it('renames only titles that held a bracket (a rename hits a live product on update)', () => {
    const changed: string[] = [];
    for (const set of sets) {
      const before = oldTitlesOf(set);
      titlesOf(set).forEach((after, i) => {
        if (after === before[i]) return;
        expect(before[i]).toMatch(/[[\]]/);
        changed.push(`${before[i]} → ${after}`);
      });
    }
    expect(changed).toEqual([
      'Lost Soul "Humble" [James 4:6 (Proverbs 3:34) - EoT] (EoT) → Lost Soul "Humble" (EoT)',
    ]);
  });

  // Only RR2 and EoT have gone through this importer (ledger, 11/30/2026).
  // The sets below were on YTG long before it and still title badly here: two
  // trailing [..] groups ("Lost Soul [Exodus 10:10] [1st Print - K]"), a set
  // code with brackets ("CoW [Ban]"), or variants told apart by (..) rather
  // than [..] ("Panic Demon (Black)"). Pinned so a new set that titles badly
  // fails here.
  it('no title holds a [ or ], outside older sets never imported', () => {
    const withBrackets = sets.filter((s) => titlesOf(s).some((t) => /[[\]]/.test(t))).sort();
    expect(withBrackets).toEqual([
      'CoW (AB)', 'CoW [Ban]', 'GoC', 'K1P', 'L1P', 'LoC', 'Main UL [Ban]', 'Main [Ban]',
      'Pmo-P2', 'Pmo-P3', 'PoC [Ban]', 'RoA [Ban]', 'RoJ (AB)', 'T2C (AB)', 'TPC [Ban]',
    ]);
  });

  it('titles are unique within a set, outside older sets never imported', () => {
    const withDuplicates = sets.filter((s) => {
      const titles = titlesOf(s);
      return new Set(titles).size < titles.length;
    }).sort();
    expect(withDuplicates).toEqual(['10A', '3E', 'AW', 'GoC', 'Ki', 'LoC', 'Pmo-P2', 'PoC', 'TEC', 'TPC']);
  });
});

describe('normalizeLedgerRow', () => {
  const realRow: LedgerRow = {
    card_key: 'x|RR2|y',
    set_code: 'RR2',
    shopify_product_id: 'gid://shopify/Product/123456',
    shopify_variant_id: 'gid://shopify/ProductVariant/654321',
    handle: 'x-roots-2',
    status: 'created',
    media_attached: true,
    error: null,
  };

  it('neutralizes a mock-poisoned row: clears ids and media_attached', () => {
    const mockRow: LedgerRow = { ...realRow, shopify_product_id: 'gid://shopify/Product/mock-x-roots-2', shopify_variant_id: 'gid://shopify/ProductVariant/mock-x-roots-2' };
    const result = normalizeLedgerRow(mockRow);
    expect(result.shopify_product_id).toBeNull();
    expect(result.shopify_variant_id).toBeNull();
    expect(result.media_attached).toBe(false);
    // Untouched fields survive.
    expect(result.card_key).toBe(mockRow.card_key);
    expect(result.handle).toBe(mockRow.handle);
    expect(result.status).toBe(mockRow.status);
  });

  it('leaves a real row untouched', () => {
    const result = normalizeLedgerRow(realRow);
    expect(result).toEqual(realRow);
  });

  it('leaves a row with a null product id untouched', () => {
    const row: LedgerRow = { ...realRow, shopify_product_id: null, shopify_variant_id: null };
    const result = normalizeLedgerRow(row);
    expect(result).toEqual(row);
  });
});

describe('listImportableSets', () => {
  it('includes RR2 with its official name and a plausible count', () => {
    const sets = listImportableSets();
    const rr2 = sets.find(s => s.code === 'RR2');
    expect(rr2).toBeDefined();
    expect(rr2!.name).toBe('Roots 2');
    expect(rr2!.count).toBeGreaterThan(200);
  });
});
