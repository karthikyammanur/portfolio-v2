import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../src/pages/api/contact.ts';
import { resetRateLimit, signTimestamp } from '../src/lib/contact.ts';

const send = vi.hoisted(() => vi.fn());
vi.mock('resend', () => ({ Resend: class { emails = { send }; } }));
const secret = 'test-form-secret';
const valid = { name: 'Ada', email: 'ada@example.com', message: 'A useful message about your work.' };

beforeEach(() => {
  resetRateLimit();
  send.mockReset().mockResolvedValue({ data: { id: 'test-id' }, error: null });
  for (const [key, value] of Object.entries({
    CONTACT_FORM_SECRET: secret, RESEND_API_KEY: 're_test', CONTACT_FROM: 'form@example.com',
    CONTACT_TO: 'inbox@example.com', TURNSTILE_SECRET_KEY: 'test-turnstile',
  })) vi.stubEnv(key, value);
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => Response.json({ success: true })));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function post(fields: Record<string, string> = {}, json = true) {
  const body = new URLSearchParams({ ...valid, issued: signTimestamp(Date.now() - 10_000, secret),
    ...(json ? { 'cf-turnstile-response': 'test-token' } : {}), ...fields });
  return await POST({ request: new Request('https://example.com/api/contact', {
    method: 'POST', headers: { origin: 'https://example.com', accept: json ? 'application/json' : 'text/html' }, body,
  }) } as Parameters<typeof POST>[0]);
}

describe('actual POST handler', () => {
  it('sends plain text through Resend and reports success', async () => {
    const response = await post({ message: 'Literal <script>alert(1)</script> in a message.' });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]![0]).not.toHaveProperty('html');
    expect(send.mock.calls[0]![0].text).toContain('<script>alert(1)</script>');
  });

  it('delivers a native no-JS submission with Turnstile configured', async () => {
    const response = await post({}, false);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/contact#contact-sent');
    expect(send).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [{ company_website: 'spam' }, 400, 'rejected'],
    [{ issued: 'unsigned' }, 400, 'rejected'],
    [{ 'cf-turnstile-response': '' }, 400, 'challenge'],
    [{ email: 'bad-address' }, 422, 'email_invalid'],
    [{ message: 'hi' }, 422, 'message_short'],
  ] as const)('rejects %j before sending', async (fields, status, code) => {
    const response = await post(fields);
    expect(response.status).toBe(status);
    expect((await response.json()).error).toBe(code);
    expect(send).not.toHaveBeenCalled();
  });

  it('rejects an implausibly fast submission', async () => {
    const response = await post({ issued: signTimestamp(Date.now(), secret) });
    expect(await response.json()).toEqual({ ok: false, error: 'too_fast' });
    expect(send).not.toHaveBeenCalled();
  });

  it('rejects a provider-declined challenge', async () => {
    vi.mocked(fetch).mockResolvedValue(Response.json({ success: false }));
    expect(await (await post()).json()).toEqual({ ok: false, error: 'challenge' });
    expect(send).not.toHaveBeenCalled();
  });

  it.each(['CONTACT_FORM_SECRET', 'TURNSTILE_SECRET_KEY', 'RESEND_API_KEY', 'CONTACT_FROM', 'CONTACT_TO'])(
    'fails closed when %s is missing', async (key) => {
      vi.stubEnv(key, '');
      expect((await (await post()).json()).error).toBe('unavailable');
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('does not claim success when Resend refuses the message', async () => {
    send.mockResolvedValue({ data: null, error: { message: 'provider unavailable' } });
    expect((await post()).status).toBe(502);
  });

  it('does not echo a submitted value in a native error redirect', async () => {
    const response = await post({ email: '<script>alert(1)</script>' }, false);
    expect(response.headers.get('location')).toBe('/contact#contact-email_invalid');
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses oversized requests', async () => {
    expect((await post({ message: 'x'.repeat(40_000) })).status).toBe(413);
    expect(send).not.toHaveBeenCalled();
  });

  it('limits repeated submissions before sending another email', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) expect((await post()).status).toBe(200);
    const blocked = await post();
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ ok: false, error: 'too_many' });
    expect(send).toHaveBeenCalledTimes(5);
  });
});
