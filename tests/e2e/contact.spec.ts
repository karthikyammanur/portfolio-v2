import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { signTimestamp } from '../../src/lib/contact.ts';
import { join } from 'node:path';
import site from '../../content/site.json' with { type: 'json' };

const copy = site.contact;
const shots = join(process.cwd(), 'docs/reference/contact');

// Browser widget and server provider transport are independently mocked. The
// browser still submits to the built endpoint, which must verify and send.
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': crypto.randomUUID() });
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', (route) => route.fulfill({
    contentType: 'text/javascript', body: `window.turnstile = {
      render(node) {
        node.innerHTML = '<input type="hidden" name="cf-turnstile-response">';
        this.reset();
        node.style.height = '65px';
        return 'test-widget';
      },
      reset() { document.querySelector('[name="cf-turnstile-response"]').value = 'test-pass-' + crypto.randomUUID(); }
    };`,
  }));
});

async function setRegister(page: Page, theme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'no-preference' });
  await page.addInitScript((value) => {
    localStorage.setItem('theme', value);
    Reflect.set(window, '__layoutShift', 0);
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
        if (!shift.hadRecentInput) {
          Reflect.set(window, '__layoutShift', Reflect.get(window, '__layoutShift') + shift.value);
        }
      }
    }).observe({ type: 'layout-shift', buffered: true });
  }, theme);
}

for (const theme of ['light', 'dark'] as const) {
  test(`contact ${theme}: composition, focus, axe, screenshot`, async ({ page }, info) => {
    await setRegister(page, theme);
    await page.goto('/contact');

    // The page states what it is, once.
    await expect(page.locator('h1')).toHaveText(copy.title);
    await expect(page.locator('h1')).toHaveCount(1);

    // Four fields, the three text inputs plus the message.
    for (const name of ['name', 'email', 'organisation']) {
      await expect(page.locator(`#contact-${name}`)).toBeVisible();
    }
    await expect(page.locator('#contact-message')).toBeVisible();

    // Every field has a real, associated label.
    for (const id of ['name', 'email', 'organisation', 'message']) {
      const label = page.locator(`label[for="contact-${id}"]`);
      await expect(label).toHaveCount(1);
      await expect(label).not.toBeEmpty();
    }

    // Optional is marked as optional; the rest are natively required.
    await expect(page.locator('#contact-organisation')).not.toHaveAttribute('required', '');
    for (const id of ['name', 'email', 'message']) {
      await expect(page.locator(`#contact-${id}`)).toHaveAttribute('required', '');
    }

    // The form posts somewhere real, so it works with no JavaScript at all.
    const form = page.locator('[data-contact-form]');
    await expect(form).toHaveAttribute('method', /post/i);
    await expect(form).toHaveAttribute('action', '/api/contact');

    /*
     * The honeypot must be invisible to people AND absent from assistive
     * technology, while remaining a real field a bot will fill.
     *
     * The authority here is the computed accessibility tree, read over CDP --
     * NOT getByLabel, which matches DOM labels and deliberately ignores
     * aria-hidden, so it reports the field either way and proves nothing.
     */
    const decoy = page.locator('input[name="company_website"]');
    await expect(decoy).toHaveCount(1);
    await expect(decoy).toBeHidden();
    await expect(decoy).toHaveAttribute('tabindex', '-1');

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Accessibility.enable');
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    const exposed = nodes.filter((node) => node.role?.value === 'textbox' && !node.ignored);
    const names = exposed.map((node) => String(node.name?.value ?? '').toUpperCase());

    // The four real fields are announced, and nothing else is.
    expect(exposed).toHaveLength(4);
    expect(names.some((name) => name.includes('COMPANY'))).toBe(false);
    for (const expected of ['NAME', 'EMAIL', 'ORGANISATION', 'MESSAGE']) {
      expect(names.some((name) => name.includes(expected))).toBe(true);
    }

    // A cold load pulls no third-party JavaScript: Turnstile is lazy.
    const external = await page.evaluate(() =>
      [...document.querySelectorAll('script[src]')]
        .map((node) => (node as HTMLScriptElement).src)
        .filter((src) => !src.startsWith(location.origin)),
    );
    expect(external).toEqual([]);

    // Keyboard reaches every control, and every arrival is visibly ringed.
    for (const id of ['name', 'email', 'organisation', 'message']) {
      await page.locator(`#contact-${id}`).focus();
      const outline = await page.locator(`#contact-${id}`).evaluate((node) => {
        const style = getComputedStyle(node);
        return { width: style.outlineWidth, style: style.outlineStyle };
      });
      expect(outline.style).not.toBe('none');
      expect(parseFloat(outline.width)).toBeGreaterThan(0);
    }

    const submit = page.locator('button.contact-submit');
    await submit.focus();
    const submitOutline = await submit.evaluate((node) => getComputedStyle(node).outlineStyle);
    expect(submitOutline).not.toBe('none');

    // The submit control reaches the 44px tap target the system requires.
    const box = await submit.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);

    // The challenge slot reserves its height before anything mounts, so the
    // widget cannot shift the page when it arrives.
    const reserved = await page.locator('[data-contact-challenge]').boundingBox();
    expect(reserved!.height).toBeGreaterThan(0);

    // The reserved agent slot renders nothing. Phase 4 fills it.
    await expect(page.getByText(copy.agent_label, { exact: true })).toHaveCount(0);

    // No result panel is showing before anything has been submitted.
    await expect(page.locator('[data-contact-result]:visible')).toHaveCount(0);

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    expect(await page.evaluate(() => Reflect.get(window, '__layoutShift'))).toBe(0);

    mkdirSync(shots, { recursive: true });
    await page.screenshot({
      path: join(shots, `contact-${info.project.name}-${theme}.png`),
      fullPage: true,
    });
  });
}

/*
 * The no-JS path, which is the whole reason the form is a real form. Playwright
 * with JavaScript disabled is the only honest way to test this: it exercises the
 * browser's own submit, the endpoint's redirect, and the server-rendered result.
 */
test.describe('without javascript', () => {
  test.use({ javaScriptEnabled: false });

  test('shows no result panel before a submission', async ({ page }) => {
    await page.goto('/contact');
    await expect(page.locator('[data-contact-result]:visible')).toHaveCount(0);
  });

  test('reveals the error panel the fragment names', async ({ page }) => {
    await page.goto('/contact#contact-too_fast');
    const result = page.locator('#contact-too_fast');
    await expect(result).toBeVisible();
    await expect(result).toContainText(copy.error_title);
    await expect(result).toContainText(copy.errors.too_fast);
    // Exactly one panel, never thirteen.
    await expect(page.locator('[data-contact-result]:visible')).toHaveCount(1);
  });

  test('reveals the success panel and retires the form', async ({ page }) => {
    await page.goto('/contact#contact-sent');
    const result = page.locator('#contact-sent');
    await expect(result).toBeVisible();
    await expect(result).toContainText(copy.success_title);
    await expect(result).toContainText(copy.success_body);
    await expect(page.locator('[data-contact-form]')).toBeHidden();
  });

  /*
   * The fragment is not an injection surface: it can only match an element that
   * was authored at build time, or match nothing at all.
   */
  test('reveals nothing for a fragment that names no panel', async ({ page }) => {
    await page.goto('/contact#%3Cscript%3Ealert(1)%3C%2Fscript%3E');
    await expect(page.locator('[data-contact-result]:visible')).toHaveCount(0);
    expect(await page.content()).not.toContain('<script>alert(1)</script>');
  });

  test('submits natively and is redirected to a result fragment', async ({ page }) => {
    await page.goto('/contact');
    await page.waitForTimeout(3100);
    await page.fill('#contact-name', 'Ada Lovelace');
    await page.fill('#contact-email', 'ada@example.com');
    await page.fill('#contact-message', 'A message long enough to pass validation.');
    await page.click('button.contact-submit');

    // Whatever the outcome, the visitor lands back on /contact at a panel and
    // never on a raw JSON body or an error page.
    await page.waitForURL(/\/contact#contact-sent$/);
    await expect(page.locator('[data-contact-result]:visible')).toHaveCount(1);
  });
});

test('the endpoint refuses a GET', async ({ request }) => {
  const response = await request.get('/api/contact', { maxRedirects: 0 });
  expect(response.status()).toBe(405);
});

/* Astro's own CSRF check, asserted so it is not silently lost in a future bump. */
test('the endpoint refuses a cross-site POST', async ({ request }) => {
  const response = await request.post('/api/contact', {
    headers: {
      accept: 'application/json', origin: 'https://attacker.example',
      'x-forwarded-for': '203.0.113.12',
    },
    form: { name: 'Ada', email: 'ada@example.com', message: 'A message long enough to pass.' },
  });
  expect(response.status()).toBe(403);
});

/*
 * Astro refuses a cross-site form POST, so these send the Origin header a real
 * browser would. Without it the request is rejected before the endpoint's own
 * checks run, and the test would pass for the wrong reason.
 */
test('the endpoint rejects a filled honeypot without sending', async ({ request, baseURL }) => {
  const response = await request.post('/api/contact', {
    headers: {
      accept: 'application/json', origin: baseURL!,
      // The rate limiter is keyed on this and lives in the preview process, so
      // each endpoint test needs its own identity or the later ones see 429.
      'x-forwarded-for': '203.0.113.10',
    },
    form: {
      name: 'Ada', email: 'ada@example.com',
      message: 'A message long enough to pass validation.',
      company_website: 'https://spam.example',
    },
  });
  expect(response.ok()).toBe(false);
  expect((await response.json()).error).toBe('rejected');
});

test('the endpoint rejects a submission with no valid timing token', async ({ request, baseURL }) => {
  const response = await request.post('/api/contact', {
    headers: {
      accept: 'application/json', origin: baseURL!,
      'x-forwarded-for': '203.0.113.11',
    },
    form: {
      name: 'Ada', email: 'ada@example.com',
      message: 'A message long enough to pass validation.',
      issued: String(Date.now()),
    },
  });
  expect(response.ok()).toBe(false);
  expect(['rejected', 'too_fast']).toContain((await response.json()).error);
});

for (const theme of ['light', 'dark'] as const) {
  test(`contact ${theme}: enhanced validation, retry, delivery and state captures`, async ({ page }, info) => {
    await setRegister(page, theme);
    await page.goto('/contact');
    await page.fill('#contact-name', 'Contact browser test');
    await page.fill('#contact-email', 'test@example.com');
    await page.locator('#contact-message').evaluate((node) => node.removeAttribute('minlength'));
    await page.fill('#contact-message', 'hi');
    await page.waitForTimeout(3100);
    await page.click('button.contact-submit');
    await expect(page.locator('#contact-message')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#contact-message_short')).toBeVisible();
    await expect(page.locator('#contact-message')).toBeFocused();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({ path: join(shots, `contact-${info.project.name}-${theme}-error.png`), fullPage: true });
    // The verifier consumes tokens. A retry must reset the widget and deliver.
    await page.fill('#contact-message', 'A test with literal <script>alert(1)</script> in the message.');
    await page.click('button.contact-submit');
    await expect(page.locator('#contact-sent')).toBeVisible();
    await expect(page.locator('#contact-sent')).toBeFocused();
    await expect(page.locator('[data-contact-result]:visible')).toHaveCount(1);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => Reflect.get(window, '__layoutShift'))).toBe(0);
    await page.screenshot({ path: join(shots, `contact-${info.project.name}-${theme}-success.png`), fullPage: true });
    const mails = readFileSync('.astro/contact-test-mail.jsonl', 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    const mail = mails.findLast((entry) => entry.text.includes('literal <script>'));
    expect(mail).toBeDefined();
    expect(mail).not.toHaveProperty('html');
    expect(mail.text).toContain('<script>alert(1)</script>');
  });
}

test('signed tokens are fresh per visit and never cached', async ({ request }) => {
  const first = await request.get('/contact');
  const second = await request.get('/contact');
  expect(first.headers()['cache-control']).toContain('no-store');
  const token = (html: string) => html.match(/name="issued" value="([^"]+)"/)?.[1];
  const a = token(await first.text());
  const b = token(await second.text());
  expect(a).toBeTruthy();
  expect(b).not.toBe(a);
  expect(Date.now() - Number(b!.split('.')[0])).toBeLessThan(3000);
});

test('preview compresses static and runtime HTML without changing content', async ({ request }) => {
  for (const route of ['/', '/contact']) {
    const compressed = await request.get(route, { headers: { 'accept-encoding': 'gzip' } });
    const plain = await request.get(route, { headers: { 'accept-encoding': 'identity' } });
    expect(compressed.headers()['content-encoding']).toBe('gzip');
    expect(plain.headers()['content-encoding']).toBeUndefined();
    // Only the per-request timing token may differ between runtime responses.
    const normalize = (html: string) => html.replace(/(name="issued" value=")[^"]*/, '$1');
    expect(normalize(await compressed.text())).toBe(normalize(await plain.text()));
  }
});

test('records each spam rejection from the built endpoint', async ({ request, baseURL }) => {
  const issued = signTimestamp(Date.now() - 30_000, 'contact-test-secret');
  const attempts: { label: string; fields: Record<string, string>; error: string }[] = [
    { label: 'honeypot', fields: { company_website: 'spam', issued }, error: 'rejected' },
    { label: 'timing', fields: { issued: signTimestamp(Date.now(), 'contact-test-secret') }, error: 'too_fast' },
    { label: 'turnstile', fields: { issued, 'cf-turnstile-response': 'invalid' }, error: 'challenge' },
  ];
  const evidence = [];
  for (const attempt of attempts) {
    const response = await request.post('/api/contact', {
      headers: { accept: 'application/json', origin: baseURL!, 'x-forwarded-for': crypto.randomUUID() },
      form: { name: 'Spam test', email: 'test@example.com', message: 'A message long enough to validate.', ...attempt.fields },
    });
    const body = await response.text();
    expect(response.status()).toBe(400);
    expect(JSON.parse(body)).toEqual({ ok: false, error: attempt.error });
    evidence.push({ layer: attempt.label, status: response.status(), body });
  }
  writeFileSync(join(shots, 'spam-evidence.json'), JSON.stringify({
    environment: 'Built endpoint; Cloudflare and Resend transport mocked', rejections: evidence,
  }, null, 2) + '\n');
});
