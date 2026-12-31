import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The columns the live table lets us write. PostgREST refuses a row with any other.
const COLUMNS = ['discord_message_id', 'author_name', 'content', 'message_date'];

type Row = Record<string, string>;
let table: Row[];
let failInsert: boolean;

vi.mock('@/lib/pricing/supabase-admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        order: () => ({
          limit: () => ({
            maybeSingle: async () => ({ data: table[table.length - 1] ?? null, error: null }),
          }),
        }),
      }),
      upsert: (rows: Row[]) => ({
        select: async () => {
          const unknown = Object.keys(rows[0]).find((c) => !COLUMNS.includes(c));
          if (unknown) return { data: null, error: { message: `no column '${unknown}'` } };
          if (failInsert) return { data: null, error: { message: 'insert refused' } };
          table.push(...rows);
          return { data: rows, error: null };
        },
      }),
    }),
  }),
}));

import { syncDiscordRulings } from '../discord-sync';

const START = 1483247195301089350n; // the newest message saved in March 2026
const message = (n: number) => ({
  id: String(START + BigInt(n)),
  author: { id: '1', username: 'judge' },
  content: `ruling ${n}`,
  timestamp: '2026-03-17T00:00:00Z',
  type: 0,
});
const channel = Array.from({ length: 250 }, (_, i) => message(i + 1));

beforeEach(() => {
  table = [{ discord_message_id: String(START) }];
  failInsert = false;
  vi.stubEnv('DISCORD_TOKEN', 'token');
  vi.stubEnv('DISCORD_CHANNEL_ID', 'channel');
  // Discord gives the oldest messages after the cursor, newest first in the page
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const after = BigInt(new URL(url).searchParams.get('after')!);
    return Response.json(channel.filter((m) => BigInt(m.id) > after).slice(0, 100).reverse());
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('syncDiscordRulings', () => {
  it('copies everything since the newest saved message, however old that is', async () => {
    const result = await syncDiscordRulings();
    expect(result).toEqual({ fetched: 250, newMessages: 250, skipped: 0 });
    expect(new Set(table.map((r) => r.discord_message_id)).size).toBe(251);
  });

  it('fails, without reading further, when a page cannot be saved', async () => {
    failInsert = true;
    await expect(syncDiscordRulings()).rejects.toThrow('insert refused');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
