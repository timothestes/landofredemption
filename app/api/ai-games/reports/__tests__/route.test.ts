import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { quickMove } from '@/lib/battleRules/ai';
import { playGame } from '@/lib/battleRules/game';
import { newGame } from '@/lib/aiGames/replay';

const insert = vi.fn(async (..._: unknown[]) => ({ error: null as null | { message: string } }));
const sendEmail = vi.fn(async (..._: unknown[]) => ({ success: true }));
/** In each of the two tables of reports. */
let count = 1;
vi.mock('@/utils/supabase/admin', () => ({ createAdminClient: () => ({ from: () => ({ insert, select: () => ({ gte: async () => ({ count }) }) }) }) }));
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }));
vi.mock('@/lib/api/rateLimit', () => ({ extractClientIp: () => '1.2.3.4', rateLimitForUnauthIp: async () => ({ success: true }) }));
vi.mock('@/utils/email', () => ({ sendEmail }));

const { POST } = await import('../route');
const send = (body: unknown) => POST(new NextRequest('http://localhost/api/ai-games/reports', { method: 'POST', body: JSON.stringify(body) }));

let s = newGame('K', 7);
while (s.game.turn < 4) s = playGame(s, quickMove(s, () => 0.5));
const report = { id: '3f0a1c52-7a5e-4d0b-9c1e-0d9c6a1f2b3c', deck: 'K', level: 'easy', seed: 7, moves: s.game.moves, note: ' A <b>card</b> vanished ', screen: '844x390' };

describe('POST /api/ai-games/reports', () => {
  beforeEach(() => {
    insert.mockClear();
    sendEmail.mockClear();
    count = 1;
  });

  it('keeps the words with an unfinished game, and tells of it', async () => {
    expect((await send(report)).status).toBe(200);
    expect(insert.mock.calls[0][0]).toMatchObject({ game_id: report.id, note: 'A <b>card</b> vanished', screen: '844x390', moves: report.moves, log: s.log, user_id: null });
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ html: expect.stringContaining('A &lt;b&gt;card&lt;/b&gt; vanished') });
  });

  it('keeps a game the rules cannot repeat', async () => {
    expect((await send({ ...report, moves: [999] })).status).toBe(200);
    expect(insert.mock.calls[0][0]).toMatchObject({ moves: [999], log: null });
  });

  it('stops emailing when many come in, but keeps them', async () => {
    count = 10;
    await send(report);
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ subject: expect.stringContaining('Problem reported') });
    sendEmail.mockClear();
    count = 11;
    expect((await send(report)).status).toBe(200);
    expect(insert).toHaveBeenCalledTimes(2);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('says so when it was not kept', async () => {
    insert.mockResolvedValueOnce({ error: { message: 'down' } });
    expect((await send(report)).status).toBe(500);
    for (const bad of [null, { ...report, note: '  ' }, { ...report, note: 'x'.repeat(2001) }, { ...report, deck: 'M' }]) expect((await send(bad)).status).toBe(422);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
