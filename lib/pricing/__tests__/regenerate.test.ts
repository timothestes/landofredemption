import { describe, it, expect, vi } from 'vitest';

let currentStub: any;
vi.mock('../supabase-admin', () => ({ getSupabaseAdmin: () => currentStub }));

import { regenerateCardPrices } from '../matching';

describe('regenerateCardPrices', () => {
  it('drops the saved price of a card whose listing went to $0', async () => {
    const mappings = [
      { card_key: 'On|S|on', shopify_products: { price: '5.00', handle: 'on', title: 'On (S)' } },
      { card_key: 'Off "x"|S|off', shopify_products: { price: '0.00', handle: 'off', title: 'Off (S)' } },
    ];
    const upserted: string[] = [];
    const deleted: string[] = [];
    currentStub = {
      from: (table: string) => {
        const q: any = {
          select: () => q,
          in: () => q,
          not: () => q,
          range: () => Promise.resolve({ data: table === 'card_price_mappings' ? mappings : [], error: null }),
          ilike: () => Promise.resolve({ data: [], error: null }),
          upsert: (rows: any[]) => {
            upserted.push(...rows.map((r) => r.card_key));
            return Promise.resolve({ error: null });
          },
          delete: () => ({
            filter: (_col: string, _op: string, list: string) => {
              deleted.push(list);
              return Promise.resolve({ error: null });
            },
          }),
        };
        return q;
      },
    };

    await regenerateCardPrices();

    expect(upserted).toEqual(['On|S|on']);
    expect(deleted).toEqual(['("Off \\"x\\"|S|off")']);
  });
});
