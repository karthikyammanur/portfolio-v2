import { expect, test } from '@playwright/test';
import site from '../../content/site.json' with { type: 'json' };

test('renders the social card with loaded Archivo at its exact export size', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto('/og');
  const fontLoaded = await page.evaluate(async () => {
    const faces = await document.fonts.load('700 120px Archivo');
    await document.fonts.ready;
    return faces.length > 0 && faces.every(face => face.status === 'loaded');
  });
  expect(fontLoaded).toBe(true);
  const card = page.locator('[data-og-card]');
  const heading = page.getByRole('heading', { name: site.social_card });
  await expect(heading).toBeVisible();
  const bounds = await heading.boundingBox();
  expect(bounds!.x).toBe(96);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(1104);
  expect(bounds!.y + bounds!.height).toBeLessThan(630);
  await expect(card.locator('circle')).toHaveCount(3);
  await expect(card).toHaveCSS('width', '1200px');
  await expect(card).toHaveCSS('height', '630px');
  await card.screenshot({ path: 'public/og.png', animations: 'disabled' });
});
