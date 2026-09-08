import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendContactMail } from '../src/lib/contact-mail.ts';
import type { MailPayload } from '../src/lib/contact.ts';

const sendMail = vi.hoisted(() => vi.fn());
const createTransport = vi.hoisted(() => vi.fn(() => ({ sendMail })));
vi.mock('nodemailer', () => ({ default: { createTransport } }));

const message: MailPayload = {
  replyTo: 'ada@example.com',
  subject: 'Contact form: Ada',
  text: 'Literal <script>alert(1)</script> as plain text.',
};
const testTransport = Symbol.for('karthikyammanur.contact.test-mail-transport');

beforeEach(() => {
  createTransport.mockClear();
  sendMail.mockReset().mockResolvedValue({ accepted: ['inbox@example.com'], rejected: [] });
  vi.stubEnv('GMAIL_USER', 'sender@gmail.com');
  vi.stubEnv('GMAIL_APP_PASSWORD', 'abcd efgh ijkl mnop');
  vi.stubEnv('CONTACT_TO', 'inbox@example.com');
  Reflect.deleteProperty(globalThis, testTransport);
});

afterEach(() => {
  vi.unstubAllEnvs();
  Reflect.deleteProperty(globalThis, testTransport);
});

describe('Gmail SMTP transport', () => {
  it('sends the provider-neutral payload as plain text over authenticated port 587', async () => {
    await expect(sendContactMail(message)).resolves.toEqual({ ok: true });
    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: 'sender@gmail.com', pass: 'abcdefghijklmnop' },
    });
    expect(sendMail).toHaveBeenCalledWith({
      from: 'sender@gmail.com',
      to: 'inbox@example.com',
      ...message,
    });
    expect(sendMail.mock.calls[0]![0]).not.toHaveProperty('html');
    expect(sendMail.mock.calls[0]![0].text).toContain('<script>alert(1)</script>');
  });

  it.each(['GMAIL_USER', 'GMAIL_APP_PASSWORD', 'CONTACT_TO'])(
    'fails closed before opening SMTP when %s is missing', async (name) => {
      vi.stubEnv(name, '');
      await expect(sendContactMail(message)).resolves.toEqual({ ok: false, reason: 'configuration' });
      expect(createTransport).not.toHaveBeenCalled();
    },
  );

  it('reports a rejected recipient as a transport failure', async () => {
    sendMail.mockResolvedValue({ accepted: [], rejected: ['inbox@example.com'] });
    await expect(sendContactMail(message)).resolves.toEqual({ ok: false, reason: 'transport' });
  });

  it('reports an SMTP exception without exposing it to the endpoint', async () => {
    sendMail.mockRejectedValue(new Error('SMTP unavailable'));
    await expect(sendContactMail(message)).resolves.toEqual({ ok: false, reason: 'transport' });
  });

  it('lets the built endpoint harness replace only the transport boundary', async () => {
    const capture = vi.fn().mockResolvedValue(undefined);
    Reflect.set(globalThis, testTransport, capture);
    await expect(sendContactMail(message)).resolves.toEqual({ ok: true });
    expect(capture).toHaveBeenCalledWith(message);
    expect(createTransport).not.toHaveBeenCalled();
  });
});
