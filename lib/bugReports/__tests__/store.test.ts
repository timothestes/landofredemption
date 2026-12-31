import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

const sendEmail = vi.fn(async (..._: unknown[]) => ({ success: true }));
vi.mock('@/utils/email', () => ({ sendEmail }));
const { deleteReports, emailAboutReport } = await import('../store');

describe('emailAboutReport', () => {
  it('counts both kinds of report, and says once that more are waiting', async () => {
    const send = async (bugs: number, games: number) => {
      sendEmail.mockClear();
      const db = { from: (t: string) => ({ select: () => ({ gte: async () => ({ count: t === 'bug_reports' ? bugs : games }) }) }) };
      await emailAboutReport(db as unknown as SupabaseClient, { subject: 'Bug report', html: 'x', replyTo: 'a@b.co' });
      return (sendEmail.mock.calls[0]?.[0] as { subject: string } | undefined)?.subject;
    };
    expect(await send(15, 5)).toBe('[Land of Redemption] Bug report');
    expect(await send(15, 6)).toBe('[Land of Redemption] More bug reports are waiting');
    expect(await send(16, 6)).toBeUndefined();
  });
});

describe('deleteReports', () => {
  const setup = (removeError: { message: string } | null) => {
    const steps: string[] = [];
    const db = {
      from: (table: string) => ({
        select: () => ({ in: () => ({ gt: async () => ({ data: [{ id: 'a', screenshots: 2 }], error: null }) }) }),
        delete: () => ({ in: async (_: string, ids: string[]) => { steps.push(`${table} ${ids}`); return { error: null }; } }),
      }),
      storage: { from: () => ({ remove: async (paths: string[]) => { steps.push(paths.join()); return { error: removeError }; } }) },
    } as unknown as SupabaseClient;
    return { db, steps };
  };

  it('deletes the screenshots before the report', async () => {
    const { db, steps } = setup(null);
    await deleteReports(db, 'bug', ['a', 'b']);
    expect(steps).toEqual(['a/0.jpg,a/1.jpg', 'bug_reports a,b']);
  });

  it('keeps the report when its screenshots could not be deleted', async () => {
    const { db, steps } = setup({ message: 'down' });
    await expect(deleteReports(db, 'bug', ['a'])).rejects.toThrow('down');
    expect(steps).toEqual(['a/0.jpg,a/1.jpg']);
  });
});
