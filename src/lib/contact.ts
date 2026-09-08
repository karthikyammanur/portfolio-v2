/**
 * Contact form: validation, spam layers, and the plain-text mail body.
 *
 * This module is the ONE place the contact form's rules live. The endpoint
 * imports it and the tests import it, so a rule can never be asserted in a test
 * while the endpoint does something else -- the same single-content-path
 * discipline the rest of this repo applies to pages and MCP tools.
 *
 * Nothing here reads a secret at module scope. Secrets are passed in by the
 * caller, so importing this file from a test does not require credentials.
 */
import { z } from 'zod';
import { createHmac, timingSafeEqual } from 'node:crypto';

/** No public fallback: missing configuration must never produce sendable forms. */
export function formSecret(): string | undefined {
  return process.env['CONTACT_FORM_SECRET']?.trim() || undefined;
}

/**
 * Field limits. These are numbers, so they live in code -- content/site.json
 * copy cannot contain a digit (src/lib/site.ts prose()), which is why the error
 * strings say "longer than the form accepts" rather than naming a count.
 */
export const LIMITS = {
  name: 120,
  email: 254,
  organisation: 160,
  messageMin: 12,
  messageMax: 4000,
} as const;

/**
 * Every failure the endpoint can return. The client and the no-JS redirect both
 * carry ONLY one of these codes -- never anything the visitor typed -- so there
 * is no path by which submitted text reaches the HTML. Nothing to escape,
 * because nothing crosses.
 */
export const ERROR_CODES = [
  'name_required', 'name_long',
  'email_required', 'email_invalid',
  'organisation_long',
  'message_required', 'message_short', 'message_long',
  'rejected', 'too_fast', 'challenge', 'too_many', 'unavailable',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export function isErrorCode(value: string): value is ErrorCode {
  return (ERROR_CODES as readonly string[]).includes(value);
}

/** Fields the visitor is allowed to influence. Anything else is discarded. */
export const ContactSchema = z.object({
  name: z.string().trim().min(1, 'name_required').max(LIMITS.name, 'name_long'),
  email: z
    .string()
    .trim()
    .min(1, 'email_required')
    .max(LIMITS.email, 'email_invalid')
    .pipe(z.email('email_invalid')),
  organisation: z.string().trim().max(LIMITS.organisation, 'organisation_long').optional(),
  message: z
    .string()
    .trim()
    .min(1, 'message_required')
    .min(LIMITS.messageMin, 'message_short')
    .max(LIMITS.messageMax, 'message_long'),
});

export type ContactInput = z.infer<typeof ContactSchema>;

/**
 * Field order for reporting. Zod returns issues unordered relative to the form,
 * and an error summary that jumps around the page is worse than no summary.
 */
const FIELD_ORDER = ['name', 'email', 'organisation', 'message'] as const;

export interface FieldErrors {
  readonly name?: ErrorCode;
  readonly email?: ErrorCode;
  readonly organisation?: ErrorCode;
  readonly message?: ErrorCode;
}

/** Validate, returning per-field codes in form order. */
export function validate(
  input: unknown,
): { ok: true; data: ContactInput } | { ok: false; errors: FieldErrors; first: ErrorCode } {
  const result = ContactSchema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };

  const errors: Record<string, ErrorCode> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (typeof field !== 'string' || field in errors) continue;
    if (isErrorCode(issue.message)) errors[field] = issue.message;
  }

  // An empty-but-present field trips Zod's own "required" text rather than ours
  // when the value is absent entirely, so fall back per field.
  const first =
    FIELD_ORDER.map((field) => errors[field]).find((code) => code !== undefined) ?? 'rejected';
  return { ok: false, errors, first };
}

/* -------------------------------------------------------------------------- */
/* Spam layer 1: honeypot                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Named to look worth filling in to a bot scanning for autofill targets, and
 * kept out of both the visual page and the accessibility tree by the markup
 * around it. A real visitor cannot see it, tab to it, or hear it announced.
 */
export const HONEYPOT_FIELD = 'company_website';

export function honeypotTripped(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

/* -------------------------------------------------------------------------- */
/* Spam layer 2: signed submission timing                                      */
/* -------------------------------------------------------------------------- */

/**
 * A form rendered and submitted within this window was almost certainly not
 * typed by a person. A form older than the ceiling is a stale tab, and its
 * signature is refused so a captured token cannot be replayed indefinitely.
 */
export const MIN_ELAPSED_MS = 3_000;
export const MAX_ELAPSED_MS = 12 * 60 * 60 * 1000;

/**
 * The timestamp is HMAC-signed because an unsigned one is rewritten by the
 * exact bot it exists to stop -- it would be a speed bump that announces its own
 * height. The signature makes the timing check as hard to forge as the secret.
 */
export function signTimestamp(issuedAt: number, secret: string): string {
  const payload = String(issuedAt);
  const mac = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${mac}`;
}

export function verifyTimestamp(
  token: unknown,
  secret: string,
  now: number = Date.now(),
): { ok: true } | { ok: false; code: Extract<ErrorCode, 'too_fast' | 'rejected'> } {
  if (typeof token !== 'string') return { ok: false, code: 'rejected' };
  const separator = token.lastIndexOf('.');
  if (separator <= 0) return { ok: false, code: 'rejected' };

  const payload = token.slice(0, separator);
  const provided = token.slice(separator + 1);
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');

  // Compare in constant time, and only after a length check: timingSafeEqual
  // throws on a length mismatch rather than returning false.
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, code: 'rejected' };

  const issuedAt = Number(payload);
  if (!Number.isFinite(issuedAt)) return { ok: false, code: 'rejected' };

  const elapsed = now - issuedAt;
  if (elapsed < MIN_ELAPSED_MS) return { ok: false, code: 'too_fast' };
  if (elapsed > MAX_ELAPSED_MS) return { ok: false, code: 'rejected' };
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Spam layer 3: Cloudflare Turnstile                                          */
/* -------------------------------------------------------------------------- */

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/**
 * Verify a Turnstile token. `fetchImpl` is injectable so the tests can prove the
 * rejection path without reaching the network.
 */
export async function verifyTurnstile(
  token: unknown,
  secret: string,
  remoteIp?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (typeof token !== 'string' || token === '' || token.length > 2048) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp !== undefined && remoteIp !== '') body.set('remoteip', remoteIp);

  try {
    const response = await fetchImpl(TURNSTILE_VERIFY_URL, {
      method: 'POST', body, signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return false;
    const result: unknown = await response.json();
    return typeof result === 'object' && result !== null && (result as { success?: unknown }).success === true;
  } catch {
    // A verification service that cannot be reached must not silently admit the
    // submission. Failing closed is the only safe direction here.
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Rate limiting                                                               */
/* -------------------------------------------------------------------------- */

export const RATE_LIMIT_MAX = 5;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

/**
 * A sliding window in module scope.
 *
 * BE HONEST ABOUT WHAT THIS IS: it is per-instance and it resets on a cold
 * start, so it is not durable in the sense a KV store would be. It raises the
 * cost of casual abuse and it costs zero dependencies and zero services, which
 * is the right trade for one contact form on a personal site. It is the fourth
 * layer behind the honeypot, the signed timing check, and Turnstile -- not the
 * only thing standing in the way.
 *
 * If this form ever attracts determined abuse, the upgrade is Vercel KV and a
 * shared window, and that is a deliberate decision to make then, not now.
 */
const hits = new Map<string, number[]>();

export function rateLimit(
  key: string,
  now: number = Date.now(),
  max: number = RATE_LIMIT_MAX,
  windowMs: number = RATE_LIMIT_WINDOW_MS,
): boolean {
  const cutoff = now - windowMs;

  // Sweep on write. Without this the Map grows for the life of the instance,
  // which turns a spam defence into a memory leak.
  for (const [entry, times] of hits) {
    const live = times.filter((time) => time > cutoff);
    if (live.length === 0) hits.delete(entry);
    else hits.set(entry, live);
  }

  const recent = (hits.get(key) ?? []).filter((time) => time > cutoff);
  if (recent.length >= max) return false;
  recent.push(now);
  hits.set(key, recent);
  return true;
}

/** Exposed so tests start from a known state. Not used by the endpoint. */
export function resetRateLimit(): void {
  hits.clear();
}

/**
 * Identify the caller without storing an address. The salt is the same secret
 * that signs timestamps, so the digest is not reversible by anyone holding only
 * the logs.
 */
export function clientKey(headers: Headers, secret: string): string {
  const forwarded = headers.get('x-forwarded-for') ?? '';
  const ip = forwarded.split(',')[0]?.trim() ?? '';
  return createHmac('sha256', secret).update(ip || 'unknown').digest('base64url');
}

/* -------------------------------------------------------------------------- */
/* The message                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Strip anything that could break out of a header line. A newline in a subject
 * is how header injection starts, so it never reaches one.
 */
export function headerSafe(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export interface MailPayload {
  readonly from: string;
  readonly to: string;
  readonly replyTo: string;
  readonly subject: string;
  readonly text: string;
}

/**
 * Build the message as PLAIN TEXT ONLY.
 *
 * There is deliberately no `html` field anywhere in this module. That is what
 * makes a submitted <script> inert on arrival: not escaping, which can be got
 * wrong, but the absence of any HTML part for a mail client to interpret. A
 * reviewer can confirm the property by grepping this file for "html" and
 * finding nothing.
 */
export function buildMail(
  input: ContactInput,
  options: { readonly from: string; readonly to: string },
): MailPayload {
  const organisation = input.organisation !== undefined && input.organisation !== '' ? input.organisation : '-';

  // Normalise line endings so the body reads the same in every client, and cap
  // consecutive blank lines so a wall of newlines cannot pad a message.
  const message = input.message.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n');

  const text = [
    `Name: ${headerSafe(input.name)}`,
    `Email: ${headerSafe(input.email)}`,
    `Organisation: ${headerSafe(organisation)}`,
    '',
    'Message:',
    message,
    '',
    '-- ',
    'Sent from the contact form on karthikyammanur.me',
  ].join('\n');

  return {
    from: options.from,
    to: options.to,
    replyTo: headerSafe(input.email),
    subject: headerSafe(`Contact form: ${input.name}`),
    text,
  };
}
