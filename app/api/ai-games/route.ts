import { NextRequest, NextResponse } from 'next/server';
import { extractClientIp, rateLimitForUnauthIp } from '@/lib/api/rateLimit';
import { readFinishedGame, replay } from '@/lib/aiGames/replay';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';

// Keeps a finished game against the computer (ai_games, migration 149). Signed
// out or not: the admin client writes only what the rules engine worked out.
export async function POST(request: NextRequest) {
  try {
    const allowed = await rateLimitForUnauthIp(`ai-games:${extractClientIp(request)}`);
    if (!allowed.success) return NextResponse.json({ error: 'Too many games at once' }, { status: 429 });
  } catch (err) {
    // Without the limiter the game is still worth keeping.
    console.error('[ai-games] rate limit unavailable:', err);
  }

  const game = readFinishedGame(await request.json().catch(() => null));
  const result = game && replay(game);
  if (!game || !result) return NextResponse.json({ error: 'Not a finished game' }, { status: 422 });

  const { data: { user } } = await (await createClient()).auth.getUser();
  const { error } = await createAdminClient().from('ai_games').upsert(
    { ...game, ...result, user_id: user?.id ?? null, version: process.env.VERCEL_GIT_COMMIT_SHA ?? null },
    { onConflict: 'id', ignoreDuplicates: true },
  );
  if (error) {
    console.error('[ai-games] not saved:', error.message);
    return NextResponse.json({ error: 'Not saved' }, { status: 500 });
  }
  return NextResponse.json({ saved: true });
}
