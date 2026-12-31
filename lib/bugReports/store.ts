import type { SupabaseClient } from '@supabase/supabase-js';
import { sendEmail } from '@/utils/email';

const TO = 'baboonytim@gmail.com';
const BUCKET = 'bug-screenshots';
/** Both kinds of report together, so that a flood leaves room for the emails that registrations need. */
const EMAILS_A_DAY = 20;

/** The site's own kinds of report: from the form, and from a game against the computer. */
export const TABLES = { bug: 'bug_reports', ai: 'ai_game_reports' } as const;
export type ReportKind = keyof typeof TABLES;

export const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const screenshotPaths = (id: string, count: number) => Array.from({ length: count }, (_, i) => `${id}/${i}.jpg`);
export const screenshotBucket = (db: SupabaseClient) => db.storage.from(BUCKET);

/** Emails about a report that was just saved. Past the day's allowance it says once that more are waiting, then nothing. */
export async function emailAboutReport(db: SupabaseClient, email: { subject: string; html: string; replyTo?: string }) {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const counts = await Promise.all(Object.values(TABLES).map((table) =>
    db.from(table).select('id', { count: 'exact', head: true }).gte('created_at', since)));
  const today = counts.reduce((sum, { count }) => sum + (count ?? 0), 0);
  if (today > EMAILS_A_DAY + 1) return;
  const list = '<p><a href="https://landofredemption.com/admin/reports">All reports</a></p>';
  await sendEmail(today <= EMAILS_A_DAY
    ? { to: TO, ...email, subject: `[Land of Redemption] ${email.subject}`, html: email.html + list }
    : { to: TO, subject: '[Land of Redemption] More bug reports are waiting', html: `<p>There were more than ${EMAILS_A_DAY} reports in a day. The rest come without an email.</p>${list}` });
}

/** Deletes reports with their screenshots. The files go first, so a run that fails halfway can be repeated. */
export async function deleteReports(db: SupabaseClient, kind: ReportKind, ids: string[]) {
  if (ids.length === 0) return;
  if (kind === 'bug') {
    const { data, error } = await db.from(TABLES.bug).select('id, screenshots').in('id', ids).gt('screenshots', 0);
    if (error) throw new Error(`read reports: ${error.message}`);
    const paths = data.flatMap((r) => screenshotPaths(r.id, r.screenshots));
    if (paths.length > 0) {
      const { error } = await screenshotBucket(db).remove(paths);
      if (error) throw new Error(`delete screenshots: ${error.message}`);
    }
  }
  const { error } = await db.from(TABLES[kind]).delete().in('id', ids);
  if (error) throw new Error(`delete reports: ${error.message}`);
}

const DAY = 86_400_000;
const BATCH = 100;

/** Deletes what is 90 days past done, or a year old. */
export async function deleteOldReports(db: SupabaseClient, now = Date.now()) {
  const before = (days: number) => new Date(now - days * DAY).toISOString();
  let deleted = 0;
  for (const kind of Object.keys(TABLES) as ReportKind[]) {
    for (;;) {
      const { data, error } = await db.from(TABLES[kind]).select('id')
        .or(`done_at.lt.${before(90)},created_at.lt.${before(365)}`).limit(BATCH);
      if (error) throw new Error(`find old reports: ${error.message}`);
      await deleteReports(db, kind, data.map((r) => r.id));
      deleted += data.length;
      if (data.length < BATCH) break;
    }
  }
  return deleted;
}
