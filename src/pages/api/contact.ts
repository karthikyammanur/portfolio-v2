/**
 * The contact endpoint.
 *
 * Server rendered, per astro.config.mjs: the site is `output: 'static'` and
 * individual endpoints opt in with `prerender = false`. This is the only
 * endpoint in the deploy; /contact also renders on demand for fresh timing tokens.
 *
 * ORDER OF CHECKS IS DELIBERATE: cheapest and least forgeable first, so an
 * abusive request is refused before it costs a network call to Cloudflare or a
 * message to Resend.
 *
 *   1. method and shape
 *   2. rate limit          (no I/O)
 *   3. honeypot            (no I/O)
 *   4. signed timing       (no I/O, unforgeable without the secret)
 *   5. Turnstile           (one network call)
 *   6. Zod validation      (authoritative, regardless of what the client sent)
 *
 * The client's own validation is a convenience. Every rule above runs on every
 * request whether or not the browser ran anything.
 */
import type { APIRoute } from 'astro';
import { Resend } from 'resend';
import {
  validate,
  honeypotTripped,
  verifyTimestamp,
  verifyTurnstile,
  rateLimit,
  clientKey,
  buildMail,
  formSecret,
  HONEYPOT_FIELD,
  type ErrorCode,
  type FieldErrors,
} from '../../lib/contact.ts';

export const prerender = false;

/** Wants JSON if the enhancement script sent it; otherwise a browser navigation. */
function wantsJson(request: Request): boolean {
  return (request.headers.get('accept') ?? '').includes('application/json');
}

/**
 * Reply with a code and nothing else.
 *
 * The no-JS path is a 303 redirect to a FRAGMENT rather than rendered HTML, so
 * a refresh does not resubmit and /contact stays a static page. The fragment
 * names one of the outcome panels the page already rendered at build time; a
 * fragment matching nothing simply reveals nothing.
 *
 * ONLY a stable code crosses -- never a submitted value -- which is what makes
 * it impossible to reflect typed markup back into the page.
 */
function reply(
  request: Request,
  status: number,
  payload: { ok: boolean; error?: ErrorCode; errors?: FieldErrors },
): Response {
  if (wantsJson(request)) {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
  }

  const fragment = payload.ok ? 'contact-sent' : `contact-${payload.error ?? 'unavailable'}`;
  return new Response(null, {
    status: 303,
    headers: { location: `/contact#${fragment}`, 'cache-control': 'no-store' },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const secret = formSecret();
  const resendKey = process.env['RESEND_API_KEY'];
  const turnstileSecret = process.env['TURNSTILE_SECRET_KEY'];
  const to = process.env['CONTACT_TO'];
  const from = process.env['CONTACT_FROM'];

  if (!secret) return reply(request, 503, { ok: false, error: 'unavailable' });
  const origin = request.headers.get('origin');
  if (origin !== null && origin !== new URL(request.url).origin) {
    return reply(request, 403, { ok: false, error: 'rejected' });
  }
  // Bound the body even when Content-Length is absent or dishonest.
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  if (reader) {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > 32_768) {
        await reader.cancel();
        return reply(request, 413, { ok: false, error: 'rejected' });
      }
      chunks.push(next.value);
    }
  }

  let form: FormData;
  try {
    form = await new Response(Buffer.concat(chunks).toString('utf8'), {
      headers: { 'content-type': request.headers.get('content-type') ?? '' },
    }).formData();
  } catch {
    return reply(request, 400, { ok: false, error: 'rejected' });
  }

  const value = (field: string): string => {
    const raw = form.get(field);
    return typeof raw === 'string' ? raw : '';
  };

  // 2. Rate limit. Keyed by a digest of the address, never the address itself.
  if (!rateLimit(clientKey(request.headers, secret))) {
    return reply(request, 429, { ok: false, error: 'too_many' });
  }

  // 3. Honeypot.
  if (honeypotTripped(form.get(HONEYPOT_FIELD))) {
    return reply(request, 400, { ok: false, error: 'rejected' });
  }

  // 4. Signed timing.
  const timing = verifyTimestamp(form.get('issued'), secret);
  if (!timing.ok) {
    return reply(request, 400, { ok: false, error: timing.code });
  }

  // Native no-JS submissions use honeypot, timing, rate limiting and validation.
  // The marker is not proof of browser capabilities: bots can use that route too.
  // Enhanced submissions always require verification, including missing config.
  if (wantsJson(request) || value('enhanced') === '1' || value('cf-turnstile-response') !== '') {
    if (!turnstileSecret) return reply(request, 503, { ok: false, error: 'unavailable' });
    const forwarded = request.headers.get('x-forwarded-for') ?? '';
    const ip = forwarded.split(',')[0]?.trim();
    const passed = await verifyTurnstile(
      form.get('cf-turnstile-response'),
      turnstileSecret,
      ip,
    );
    if (!passed) {
      return reply(request, 400, { ok: false, error: 'challenge' });
    }
  }

  // 6. Validation, unconditionally.
  const result = validate({
    name: value('name'),
    email: value('email'),
    organisation: value('organisation') === '' ? undefined : value('organisation'),
    message: value('message'),
  });
  if (!result.ok) {
    return reply(request, 422, { ok: false, error: result.first, errors: result.errors });
  }

  if (!resendKey || !to || !from) {
    // Misconfiguration is a server fault, and the visitor is told to email
    // directly rather than being left believing the message was sent.
    console.error('contact: RESEND_API_KEY, CONTACT_TO, or CONTACT_FROM is not configured.');
    return reply(request, 500, { ok: false, error: 'unavailable' });
  }

  const mail = buildMail(result.data, { from, to });

  try {
    const resend = new Resend(resendKey);
    // text only. No `html` field is ever set, which is what makes a submitted
    // <script> inert on arrival -- structurally, not by escaping.
    const sent = await resend.emails.send({
      from: mail.from,
      to: mail.to,
      replyTo: mail.replyTo,
      subject: mail.subject,
      text: mail.text,
    });
    if (sent.error !== null) {
      console.error('contact: resend rejected the message', sent.error);
      return reply(request, 502, { ok: false, error: 'unavailable' });
    }
  } catch (error) {
    console.error('contact: resend threw', error instanceof Error ? error.name : 'unknown');
    return reply(request, 502, { ok: false, error: 'unavailable' });
  }

  return reply(request, 200, { ok: true });
};

/** A GET here is a mistake, not a submission. Say so rather than 404. */
export const GET: APIRoute = () =>
  new Response(null, { status: 405, headers: { allow: 'POST' } });
