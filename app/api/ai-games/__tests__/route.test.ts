import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { quickMove } from '@/lib/battleRules/ai';
import { playGame } from '@/lib/battleRules/game';
import { newGame } from '@/lib/aiGames/replay';

const upsert = vi.fn(async (..._: unknown[]) => ({ error: null as null | { message: string } }));
const limit = vi.fn(async () => ({ success: true }));
let user: { id: string } | null = null;
vi.mock('@/utils/supabase/admin', () => ({ createAdminClient: () => ({ from: () => ({ upsert }) }) }));
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) }));
vi.mock('@/lib/api/rateLimit', () => ({ extractClientIp: () => '1.2.3.4', rateLimitForUnauthIp: () => limit() }));

const { POST } = await import('../route');
const send = (body: unknown) => POST(new NextRequest('http://localhost/api/ai-games', { method: 'POST', body: JSON.stringify(body) }));

let s = newGame('K', 7);
while (s.decision) s = playGame(s, quickMove(s, () => 0.5));
const game = { id: '3f0a1c52-7a5e-4d0b-9c1e-0d9c6a1f2b3c', deck: 'K', level: 'easy', seed: 7, moves: s.game.moves, conceded: false };

describe('POST /api/ai-games', () => {
  beforeEach(() => {
    upsert.mockClear();
    user = null;
  });

  it('keeps the game with the result the rules give, whatever else was sent', async () => {
    user = { id: 'u1' };
    expect((await send({ ...game, winner: 'nobody', user_id: 'someone else' })).status).toBe(200);
    const [row, options] = upsert.mock.calls[0];
    expect(row).toMatchObject({ id: game.id, user_id: 'u1', winner: s.game.winner === 0 ? 'person' : 'computer', turns: s.game.turn, log: s.log });
    expect(options).toEqual({ onConflict: 'id', ignoreDuplicates: true });
  });

  it('keeps a signed-out game, also when the limiter is down', async () => {
    limit.mockRejectedValueOnce(new Error('down'));
    expect((await send(game)).status).toBe(200);
    expect(upsert.mock.calls[0][0]).toMatchObject({ user_id: null });
  });

  it('turns away what is not a finished game, and too many at once', async () => {
    expect((await send({ ...game, moves: [0] })).status).toBe(422);
    limit.mockResolvedValueOnce({ success: false });
    expect((await send(game)).status).toBe(429);
    expect(upsert).not.toHaveBeenCalled();
  });
});
