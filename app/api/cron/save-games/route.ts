import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { saveGames, stdbQuery } from '@/lib/gameRecords/sync';

export const maxDuration = 120;

// Runs every 5 minutes (vercel.json). It sends no email itself: it notes how the
// run went in game_records_status, and the database emails when that note goes
// stale (check_game_records, migration 148). That way a job that never runs
// is noticed too.
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse('Unauthorized', { status: 401 });
  }

  try {
    const sb = createAdminClient();
    const now = new Date().toISOString();
    try {
      const written = await saveGames(stdbQuery(), sb);
      const { error } = await sb
        .from('game_records_status')
        .update({ last_success_at: now, last_error: null, ...(written > 0 ? { last_saved_at: now } : {}) })
        .eq('id', 1);
      if (error) throw new Error(`note the run: ${error.message}`);
      return NextResponse.json({ success: true, written });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await sb.from('game_records_status').update({ last_error: message.slice(0, 1000) }).eq('id', 1);
      throw err;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[cron] save-games failed:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
