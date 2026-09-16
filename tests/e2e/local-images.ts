import { expect, type Page } from '@playwright/test';

/** Load lazy evidence images before measuring or taking a full-page capture. */
export async function loadLocalImages(page: Page): Promise<void> {
  for (const image of await page.locator('[data-local-image] img').all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate((element: HTMLImageElement) => element.decode());
    expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    scrollTo(0, 0);
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
}
