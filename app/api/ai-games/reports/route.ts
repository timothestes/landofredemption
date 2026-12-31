import { NextRequest, NextResponse } from 'next/server';
import { extractClientIp, rateLimitForUnauthIp } from '@/lib/api/rateLimit';
import { playedAgain, readReport } from '@/lib/aiGames/replay';
import { emailAboutReport, escapeHtml } from '@/lib/bugReports/store';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';

// Keeps a problem reported from a game against the computer (ai_game_reports,
// migration 150), and emails that it came in. Signed out or not.
export async function POST(request: NextRequest) {
  try {
    const allowed = await rateLimitForUnauthIp(`ai-game-reports:${extractClientIp(request)}`);
    if (!allowed.success) return NextResponse.json({ error: 'Too many reports at once' }, { status: 429 });
  } catch (err) {
    // Without the limiter the report is still worth keeping.
    console.error('[ai-game-reports] rate limit unavailable:', err);
  }

  const report = readReport(await request.json().catch(() => null));
  if (!report) return NextResponse.json({ error: 'Not a report' }, { status: 422 });
  const { id: game_id, ...rest } = report;
  // A game the rules cannot repeat may be the very problem: it is kept as sent.
  const s = playedAgain(report);

  const { data: { user } } = await (await createClient()).auth.getUser();
  const db = createAdminClient();
  const { error } = await db.from('ai_game_reports').insert({ ...rest, game_id, user_id: user?.id ?? null, version: process.env.VERCEL_GIT_COMMIT_SHA ?? null, log: s?.log ?? null });
  if (error) {
    console.error('[ai-game-reports] not saved:', error.message);
    return NextResponse.json({ error: 'Not saved' }, { status: 500 });
  }

  await emailAboutReport(db, {
    subject: 'Problem reported in a game against the computer',
    html: `<p style="white-space:pre-wrap">${escapeHtml(report.note)}</p>`
      + `<p>Deck ${report.deck}, ${report.level}, ${s ? `turn ${s.game.turn}` : 'a game the rules could not repeat'}, window ${report.screen || 'unknown'}. Game ${game_id}.</p>`
      + `<p>The last of the log:</p><pre>${escapeHtml(s?.log.slice(-12).join('\n') ?? '')}</pre>`,
  });
  return NextResponse.json({ saved: true });
}
