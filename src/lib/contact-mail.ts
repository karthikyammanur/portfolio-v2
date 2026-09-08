/** The contact form's only mail-transport seam. */
import nodemailer from 'nodemailer';
import type { MailPayload } from './contact.ts';

export type MailDelivery =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'configuration' | 'transport' };

const TEST_TRANSPORT = Symbol.for('karthikyammanur.contact.test-mail-transport');

function configured(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

/**
 * Send one plain-text contact message through Gmail SMTP.
 *
 * This is the only application file that knows the provider, SMTP settings, or
 * mail credentials. The endpoint passes a provider-neutral message and receives
 * a stable result, so changing transport does not touch validation or spam checks.
 */
export async function sendContactMail(mail: MailPayload): Promise<MailDelivery> {
  const user = configured('GMAIL_USER');
  const password = configured('GMAIL_APP_PASSWORD')?.replace(/\s+/g, '');
  const to = configured('CONTACT_TO');

  if (!user || !password || !to) {
    console.error('contact: GMAIL_USER, GMAIL_APP_PASSWORD, or CONTACT_TO is not configured.');
    return { ok: false, reason: 'configuration' };
  }

  try {
    // The built endpoint tests install this process-local hook before importing
    // the application bundle. Production never defines it.
    const testTransport: unknown = Reflect.get(globalThis, TEST_TRANSPORT);
    if (typeof testTransport === 'function') {
      await (testTransport as (message: MailPayload) => Promise<void>)(mail);
      return { ok: true };
    }

    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user, pass: password },
    });
    const sent = await transport.sendMail({
      from: user,
      to,
      replyTo: mail.replyTo,
      subject: mail.subject,
      text: mail.text,
    });

    if (sent.rejected.length > 0) {
      console.error('contact: Gmail SMTP rejected the recipient.');
      return { ok: false, reason: 'transport' };
    }
    return { ok: true };
  } catch (error) {
    console.error('contact: Gmail SMTP failed', error instanceof Error ? error.name : 'unknown');
    return { ok: false, reason: 'transport' };
  }
}
