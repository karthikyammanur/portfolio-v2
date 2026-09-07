/**
 * Let Playwright own Chrome's lifecycle. chrome-launcher's synchronous temp
 * directory removal races Windows file handles after successful audits.
 * LHCI still gathers, scores, asserts, and saves the unmodified reports.
 */
import { chromium } from '@playwright/test';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
    const child = spawn(process.execPath, [
      require.resolve('@lhci/cli/src/cli.js'), 'autorun', `--collect.settings.port=${port}`,
      ...process.argv.slice(2),
    ], {
      stdio: 'inherit', env: { ...process.env, CHROME_PATH: chromium.executablePath() },
    });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
} finally {
  await browser.close();
}

// A blocked image request can make a photographic page look artificially fast.
// Reject incomplete transfers, and retain every run's unrounded measurements.
interface Report {
  finalUrl: string;
  fetchTime: string;
  categories: Record<string, { score: number }>;
  audits: Record<string, {
    numericValue?: number;
    details?: { items?: { url?: string; resourceType?: string; statusCode?: number }[] };
  }>;
}
const reports = readdirSync('.lighthouseci').filter((file) => /^lhr-.*\.json$/.test(file));
const measurements = reports.map((file) => {
  const report = JSON.parse(readFileSync(join('.lighthouseci', file), 'utf8')) as Report;
  const failed = (report.audits['network-requests']?.details?.items ?? []).filter((request) =>
    request.resourceType === 'Image' && request.url?.startsWith('http') &&
    (request.statusCode === undefined || request.statusCode < 200 || request.statusCode >= 400));
  if (failed.length > 0) {
    console.error(`Lighthouse: ${report.finalUrl} has ${failed.length} failed image request(s).`);
    process.exitCode = 1;
  }
  return {
    url: new URL(report.finalUrl).pathname,
    fetchedAt: report.fetchTime,
    performance: report.categories['performance']?.score,
    accessibility: report.categories['accessibility']?.score,
    lcpMs: report.audits['largest-contentful-paint']?.numericValue,
    cls: report.audits['cumulative-layout-shift']?.numericValue,
    tbtMs: report.audits['total-blocking-time']?.numericValue,
    firstViewBytes: report.audits['total-byte-weight']?.numericValue,
    failedImageRequests: failed.length,
    report: join('.lighthouseci', file),
  };
});
writeFileSync('.lighthouseci/metrics.json', `${JSON.stringify(measurements, null, 2)}\n`);
console.table(measurements, ['url', 'performance', 'accessibility', 'lcpMs', 'cls', 'tbtMs', 'firstViewBytes', 'failedImageRequests']);
