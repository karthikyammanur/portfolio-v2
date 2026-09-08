/** Test-process-only provider transport. Never imported by application code. */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';

mkdirSync('.astro', { recursive: true });
writeFileSync('.astro/contact-test-mail.jsonl', '');
const networkFetch = globalThis.fetch;
const consumedTokens = new Set<string>();
Reflect.set(globalThis, Symbol.for('karthikyammanur.contact.test-mail-transport'), async (mail: unknown) => {
  appendFileSync('.astro/contact-test-mail.jsonl', `${JSON.stringify(mail)}\n`);
});
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
    const body = new URLSearchParams(String(init?.body));
    const token = body.get('response') ?? '';
    const success = token.startsWith('test-pass-') && !consumedTokens.has(token);
    consumedTokens.add(token);
    return Response.json({ success });
  }
  return networkFetch(input, init);
};
