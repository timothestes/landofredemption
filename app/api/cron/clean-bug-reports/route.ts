import { NextRequest, NextResponse } from 'next/server';
import { deleteOldReports } from '@/lib/bugReports/store';
import { createAdminClient } from '@/utils/supabase/admin';

// Runs daily (vercel.json). The Privacy page promises what it does.
export async function GET(request: NextRequest) {
  if (request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse('Unauthorized', { status: 401 });
  }
  try {
    return NextResponse.json({ success: true, deleted: await deleteOldReports(createAdminClient()) });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[cron] clean-bug-reports failed:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
