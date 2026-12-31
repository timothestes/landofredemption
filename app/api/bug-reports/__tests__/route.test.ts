import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import sharp from 'sharp';

const insert = vi.fn(async (..._: unknown[]) => ({ error: null as null | { message: string } }));
const upload = vi.fn(async (..._: unknown[]) => ({ error: null }));
const remove = vi.fn(async (..._: unknown[]) => ({ error: null }));
const sendEmail = vi.fn(async (..._: unknown[]) => ({ success: true }));
const limit = vi.fn(async (..._: unknown[]) => true);
const human = vi.fn(async (..._: unknown[]) => true);
let user: { id: string; email: string } | null = null;
vi.mock('@/utils/supabase/admin', () => ({ createAdminClient: () => ({ from: () => ({ insert, select: () => ({ gte: async () => ({ count: 1 }), eq: () => ({ maybeSingle: async () => ({ data: { username: 'Deborah' } }) }) }) }), storage: { from: () => ({ upload, remove }) } }) }));
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) }));
vi.mock('@/lib/api/rateLimit', () => ({ extractClientIp: () => '1.2.3.4', rateLimitForBugReport: limit }));
vi.mock('@/lib/turnstile', () => ({ verifyTurnstileToken: human }));
vi.mock('@/utils/email', () => ({ sendEmail }));

const { POST } = await import('../route');
const picture = async () => new File([new Uint8Array(await sharp({ create: { width: 40, height: 30, channels: 3, background: '#123' } }).png().toBuffer())], 'a.png', { type: 'image/png' });
const send = (fields: Record<string, string>, files: File[] = []) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  for (const file of files) form.append('screenshot', file);
  return POST(new NextRequest('http://localhost/api/bug-reports', { method: 'POST', body: form }));
};

describe('POST /api/bug-reports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    user = null;
  });

  it('keeps a report with its screenshots, and tells of it', async () => {
    const res = await send({ note: 'A <b>card</b> vanished', email: 'a@b.co', page: '/rulings' }, [await picture(), new File(['<script>'], 'b.png', { type: 'image/png' })]);
    // The second one is no picture.
    expect(await res.json()).toEqual({ saved: true, missing: 1 });
    const row = insert.mock.calls[0][0] as { id: string };
    expect(row).toMatchObject({ note: 'A <b>card</b> vanished', email: 'a@b.co', user_id: null, screenshots: 1 });
    expect(upload.mock.calls[0][0]).toBe(`${row.id}/0.jpg`);
    expect((await sharp(upload.mock.calls[0][1] as Buffer).metadata()).format).toBe('jpeg');
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ replyTo: 'a@b.co', html: expect.stringContaining('A &lt;b&gt;card&lt;/b&gt; vanished') });
  });

  it('does not keep the address of someone signed in', async () => {
    user = { id: 'u1', email: 'me@b.co' };
    await send({ note: 'x', email: 'other@b.co' });
    expect(insert.mock.calls[0][0]).toMatchObject({ email: null, user_id: 'u1' });
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ replyTo: 'me@b.co', html: expect.stringContaining('Deborah, me@b.co') });
  });

  it('turns away bots and floods', async () => {
    human.mockResolvedValueOnce(false);
    expect((await send({ note: 'x' })).status).toBe(403);
    expect(limit).not.toHaveBeenCalled();
    limit.mockResolvedValueOnce(false);
    expect((await send({ note: 'x' })).status).toBe(429);
    expect(insert).not.toHaveBeenCalled();
  });

  it('keeps the words but no pictures when the limiter is down', async () => {
    limit.mockRejectedValueOnce(new Error('down'));
    expect(await (await send({ note: 'x' }, [await picture()])).json()).toEqual({ saved: true, missing: 1 });
    expect(upload).not.toHaveBeenCalled();
  });

  it('leaves no screenshots behind when the report was not saved', async () => {
    insert.mockResolvedValueOnce({ error: { message: 'down' } });
    expect((await send({ note: 'x' }, [await picture()])).status).toBe(500);
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]]);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
