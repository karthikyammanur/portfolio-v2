/**
 * Contact endpoint rules.
 *
 * These assert the properties the brief calls for: server-side validation that
 * does not trust the client, three independent spam layers each rejecting on
 * their own, a rate limit, and submitted content that can never be interpreted
 * as markup by the mail client or reflected into the page.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  validate,
  honeypotTripped,
  signTimestamp,
  verifyTimestamp,
  verifyTurnstile,
  rateLimit,
  resetRateLimit,
  clientKey,
  buildMail,
  headerSafe,
  isErrorCode,
  LIMITS,
  MIN_ELAPSED_MS,
  MAX_ELAPSED_MS,
  RATE_LIMIT_MAX,
  ERROR_CODES,
} from '../src/lib/contact.ts';

const SECRET = 'test-secret';
const valid = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  organisation: 'Analytical Engines',
  message: 'I would like to talk about your work on inference systems.',
};

beforeEach(() => {
  resetRateLimit();
});

describe('validation', () => {
  it('accepts a complete submission', () => {
    const result = validate(valid);
    expect(result.ok).toBe(true);
  });

  it('accepts a submission with no organisation, since it is optional', () => {
    const result = validate({ ...valid, organisation: undefined });
    expect(result.ok).toBe(true);
  });

  it.each([
    ['name', { ...valid, name: '   ' }, 'name_required'],
    ['name too long', { ...valid, name: 'a'.repeat(LIMITS.name + 1) }, 'name_long'],
    ['email missing', { ...valid, email: '' }, 'email_required'],
    ['email malformed', { ...valid, email: 'ada-at-example' }, 'email_invalid'],
    ['email without domain', { ...valid, email: 'ada@' }, 'email_invalid'],
    ['organisation too long', { ...valid, organisation: 'o'.repeat(LIMITS.organisation + 1) }, 'organisation_long'],
    ['message missing', { ...valid, message: '' }, 'message_required'],
    ['message too short', { ...valid, message: 'hi' }, 'message_short'],
    ['message too long', { ...valid, message: 'm'.repeat(LIMITS.messageMax + 1) }, 'message_long'],
  ])('rejects %s with the right code', (_label, input, code) => {
    const result = validate(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.values(result.errors)).toContain(code);
      expect(isErrorCode(result.first)).toBe(true);
    }
  });

  it('rejects entirely unexpected input rather than throwing', () => {
    expect(validate(null).ok).toBe(false);
    expect(validate('string').ok).toBe(false);
    expect(validate({}).ok).toBe(false);
  });

  it('ignores fields the schema does not declare', () => {
    const result = validate({ ...valid, admin: true, to: 'someone-else@example.com' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(Object.keys(result.data).sort()).toEqual(['email', 'message', 'name', 'organisation']);
    }
  });
});

/* -------------------------------------------------------------------------- */

describe('spam layer 1: honeypot', () => {
  it('passes an empty honeypot', () => {
    expect(honeypotTripped('')).toBe(false);
    expect(honeypotTripped('   ')).toBe(false);
    expect(honeypotTripped(null)).toBe(false);
    expect(honeypotTripped(undefined)).toBe(false);
  });

  it('rejects a filled honeypot', () => {
    expect(honeypotTripped('https://spam.example')).toBe(true);
  });
});

describe('spam layer 2: signed timing', () => {
  it('accepts a form filled at human speed', () => {
    const now = Date.now();
    const token = signTimestamp(now - 30_000, SECRET);
    expect(verifyTimestamp(token, SECRET, now)).toEqual({ ok: true });
  });

  it('rejects a submission faster than a person could type', () => {
    const now = Date.now();
    const token = signTimestamp(now - (MIN_ELAPSED_MS - 500), SECRET);
    expect(verifyTimestamp(token, SECRET, now)).toEqual({ ok: false, code: 'too_fast' });
  });

  it('rejects a stale form so a captured token cannot be replayed forever', () => {
    const now = Date.now();
    const token = signTimestamp(now - (MAX_ELAPSED_MS + 1000), SECRET);
    expect(verifyTimestamp(token, SECRET, now)).toEqual({ ok: false, code: 'rejected' });
  });

  /*
   * The point of signing. A bot that rewrites the timestamp to look human must
   * also forge the MAC, which it cannot do without the secret.
   */
  it('rejects a forged timestamp', () => {
    const now = Date.now();
    const honest = signTimestamp(now - (MIN_ELAPSED_MS - 500), SECRET);
    const mac = honest.slice(honest.lastIndexOf('.') + 1);
    const forged = `${now - 30_000}.${mac}`;
    expect(verifyTimestamp(forged, SECRET, now).ok).toBe(false);
  });

  it('rejects an unsigned timestamp', () => {
    expect(verifyTimestamp(String(Date.now() - 30_000), SECRET).ok).toBe(false);
  });

  it('rejects a token signed with a different secret', () => {
    const token = signTimestamp(Date.now() - 30_000, 'other-secret');
    expect(verifyTimestamp(token, SECRET).ok).toBe(false);
  });

  it.each([undefined, null, '', '.', 'garbage', 'notanumber.abc'])(
    'rejects malformed token %s',
    (token) => {
      expect(verifyTimestamp(token, SECRET).ok).toBe(false);
    },
  );
});

describe('spam layer 3: Turnstile', () => {
  const ok = () => new Response(JSON.stringify({ success: true }), { status: 200 });
  const bad = () => new Response(JSON.stringify({ success: false }), { status: 200 });

  it('accepts a token Cloudflare confirms', async () => {
    await expect(verifyTurnstile('token', SECRET, undefined, ok as unknown as typeof fetch)).resolves.toBe(true);
  });

  it('rejects a token Cloudflare refuses', async () => {
    await expect(verifyTurnstile('token', SECRET, undefined, bad as unknown as typeof fetch)).resolves.toBe(false);
  });

  it('rejects an absent token without calling out', async () => {
    let called = false;
    const spy = (() => {
      called = true;
      return ok();
    }) as unknown as typeof fetch;
    await expect(verifyTurnstile('', SECRET, undefined, spy)).resolves.toBe(false);
    await expect(verifyTurnstile(undefined, SECRET, undefined, spy)).resolves.toBe(false);
    expect(called).toBe(false);
  });

  /* Fails closed. An unreachable verifier must not admit the submission. */
  it('rejects when the verification service cannot be reached', async () => {
    const throws = (() => {
      throw new Error('network down');
    }) as unknown as typeof fetch;
    await expect(verifyTurnstile('token', SECRET, undefined, throws)).resolves.toBe(false);
  });

  it('rejects on a non-ok response', async () => {
    const failing = (() => new Response('', { status: 500 })) as unknown as typeof fetch;
    await expect(verifyTurnstile('token', SECRET, undefined, failing)).resolves.toBe(false);
  });
});

/* -------------------------------------------------------------------------- */

describe('rate limit', () => {
  it('allows submissions up to the limit and refuses the next', () => {
    const now = Date.now();
    for (let index = 0; index < RATE_LIMIT_MAX; index += 1) {
      expect(rateLimit('key', now + index)).toBe(true);
    }
    expect(rateLimit('key', now + RATE_LIMIT_MAX)).toBe(false);
  });

  it('lets the window slide', () => {
    const now = Date.now();
    for (let index = 0; index < RATE_LIMIT_MAX; index += 1) rateLimit('key', now);
    expect(rateLimit('key', now)).toBe(false);
    expect(rateLimit('key', now + 11 * 60 * 1000)).toBe(true);
  });

  it('keeps callers independent', () => {
    const now = Date.now();
    for (let index = 0; index < RATE_LIMIT_MAX; index += 1) rateLimit('one', now);
    expect(rateLimit('one', now)).toBe(false);
    expect(rateLimit('two', now)).toBe(true);
  });

  it('derives a stable key without storing the address', () => {
    const headers = new Headers({ 'x-forwarded-for': '203.0.113.7, 70.41.3.18' });
    const key = clientKey(headers, SECRET);
    expect(key).toBe(clientKey(headers, SECRET));
    expect(key).not.toContain('203.0.113.7');
    expect(clientKey(new Headers({ 'x-forwarded-for': '198.51.100.1' }), SECRET)).not.toBe(key);
  });
});

/* -------------------------------------------------------------------------- */

describe('the message', () => {
  const options = { from: 'form@example.com', to: 'inbox@example.com' };

  /*
   * The property that makes a submitted <script> inert: there is no html part
   * for a mail client to interpret. Not escaping, which can be got wrong -- the
   * absence of the field entirely.
   */
  it('builds a plain-text message with no html field', () => {
    const script = '<script>alert(1)</script>';
    const result = validate({ ...valid, message: `Look at this: ${script}` });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const mail = buildMail(result.data, options);
    expect(mail).not.toHaveProperty('html');
    expect(Object.keys(mail).sort()).toEqual(['from', 'replyTo', 'subject', 'text', 'to']);
    // The markup survives verbatim as text, which is exactly right: it is
    // readable, and it is not executable.
    expect(mail.text).toContain(script);
  });

  it('never sets an html field for any input', () => {
    for (const message of ['<img src=x onerror=alert(1)>', '<b>bold</b>', 'plain text here']) {
      const result = validate({ ...valid, message: `${message} and some more words` });
      if (!result.ok) continue;
      expect(buildMail(result.data, options)).not.toHaveProperty('html');
    }
  });

  it('strips newlines from anything that reaches a header', () => {
    expect(headerSafe('Ada\r\nBcc: attacker@example.com')).toBe('Ada Bcc: attacker@example.com');
    expect(headerSafe('Ada\nX-Injected: yes')).toBe('Ada X-Injected: yes');
  });

  it('keeps a header-injection attempt out of the subject line', () => {
    const result = validate({ ...valid, name: 'Ada\r\nBcc: attacker@example.com' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const mail = buildMail(result.data, options);
    expect(mail.subject).not.toContain('\n');
    expect(mail.subject).not.toContain('\r');
  });

  it('replies to the submitted address', () => {
    const result = validate(valid);
    if (!result.ok) return;
    expect(buildMail(result.data, options).replyTo).toBe(valid.email);
  });

  it('marks an absent organisation rather than leaving a blank line', () => {
    const result = validate({ ...valid, organisation: undefined });
    if (!result.ok) return;
    expect(buildMail(result.data, options).text).toContain('Organisation: -');
  });
});

/* -------------------------------------------------------------------------- */

describe('error codes', () => {
  it('recognises every declared code and nothing else', () => {
    for (const code of ERROR_CODES) expect(isErrorCode(code)).toBe(true);
    for (const other of ['', 'admin', 'ok', '<script>']) expect(isErrorCode(other)).toBe(false);
  });
});
