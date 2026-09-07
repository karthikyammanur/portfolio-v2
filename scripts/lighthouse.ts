/**
 * Let Playwright own Chrome's lifecycle. chrome-launcher's synchronous temp
 * directory removal races Windows file handles after successful audits.
 * LHCI still gathers, scores, asserts, and saves the unmodified reports.
 */
import { chromium } from '@playwright/test';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const probe = createServer();
await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
const address = probe.address();
if (address === null || typeof address === 'string') throw new Error('No local debug port available.');
const port = address.port;
await new Promise<void>((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
const browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`] });
try {
  process.exitCode = await new Promise<number>((resolve, reject) => {
    const child = spawn(process.execPath, [require.resolve('@lhci/cli/src/cli.js'), 'autorun', `--collect.settings.port=${port}`], {
      stdio: 'inherit', env: { ...process.env, CHROME_PATH: chromium.executablePath() },
    });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
} finally {
  await browser.close();
}
