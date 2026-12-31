import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { extractClientIp, rateLimitForBugReport } from '@/lib/api/rateLimit';
import { browserName, MOST_SCREENSHOTS, readBugReport } from '@/lib/bugReports/report';
import { emailAboutReport, escapeHtml, screenshotBucket, screenshotPaths } from '@/lib/bugReports/store';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Written anew, so nothing hidden in a file (or where the photo was taken) is kept. Null if it is not a picture. */
async function redraw(file: File): Promise<Buffer | null> {
  try {
    return await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 30_000_000 })
      .rotate().resize(2576, 2576, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  } catch {
    return null;
  }
}

// Keeps a bug report from anywhere on the site (bug_reports, migration 152),
// and emails that it came in. Signed out or not.
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const report = form ? readBugReport(form) : 'no note';
  if (!form || report === 'no note') return refuse('Not a report', 422);
  if (report === 'bad email') return refuse('bad email', 422);

  const ip = extractClientIp(request);
  if (!(await verifyTurnstileToken(form.get('token')?.toString(), ip))) return refuse('bot check', 403);

  const { data: { user } } = await (await createClient()).auth.getUser();
  let limited = true;
  try {
    if (!(await rateLimitForBugReport(ip, user?.id))) return refuse('Too many reports at once', 429);
  } catch (err) {
    // Without the limiter the words are still worth keeping, but no pictures.
    console.error('[bug-reports] rate limit unavailable:', err);
    limited = false;
  }

  const db = createAdminClient();
  const id = randomUUID();
  const files = form.getAll('screenshot').filter((f): f is File => typeof f !== 'string').slice(0, MOST_SCREENSHOTS);
  let screenshots = 0;
  for (const file of limited ? files : []) {
    const picture = await redraw(file);
    if (!picture) continue;
    const { error } = await screenshotBucket(db).upload(`${id}/${screenshots}.jpg`, picture, { contentType: 'image/jpeg' });
    if (error) console.error('[bug-reports] screenshot not saved:', error.message);
    else screenshots++;
  }

  const browser = browserName(request.headers.get('user-agent') ?? '');
  const email = user ? null : report.email;
  const { error } = await db.from('bug_reports').insert({ ...report, id, email, browser, screenshots, user_id: user?.id ?? null, version: process.env.VERCEL_GIT_COMMIT_SHA ?? null });
  if (error) {
    console.error('[bug-reports] not saved:', error.message);
    if (screenshots > 0) await screenshotBucket(db).remove(screenshotPaths(id, screenshots));
    return refuse('Not saved', 500);
  }

  const username = user && (await db.from('profiles').select('username').eq('id', user.id).maybeSingle()).data?.username;
  const facts = [
    user && [username, user.email].filter(Boolean).join(', '),
    report.place, report.page, browser, report.screen,
    report.game && `online game ${report.game.id}, turn ${report.game.turn}`,
    report.error && `error: ${report.error}`,
    screenshots > 0 && `${screenshots} screenshot${screenshots === 1 ? '' : 's'} in the list`,
    !user && email && `signed out, says their email is ${email}`,
  ].filter((fact): fact is string => !!fact);
  await emailAboutReport(db, {
    subject: 'Bug report',
    html: `<p style="white-space:pre-wrap">${escapeHtml(report.note)}</p><p>${facts.map(escapeHtml).join('<br>')}</p>`,
    replyTo: user?.email ?? email ?? undefined,
  });
  return NextResponse.json({ saved: true, missing: files.length - screenshots });
}
