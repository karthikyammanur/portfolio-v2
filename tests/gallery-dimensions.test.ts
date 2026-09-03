/**
 * Gate 6 -- every gallery image declares real intrinsic dimensions.
 *
 * The site's CLS budget is 0.01, enforced in CI by `pnpm lh`. An image without
 * intrinsic width and height has no aspect ratio until its bytes arrive, so the
 * page reflows when they do. One such image blows the budget by itself.
 *
 * Three things defend against that, and this is the third:
 *   1. scripts/export-cloudinary.ts refuses to write an entry with a zero or
 *      missing dimension.
 *   2. src/components/Image.astro requires width and height as props and throws
 *      on a non-positive value.
 *   3. This test, which runs against the COMMITTED content/gallery.json.
 *
 * The third matters because gallery.json is committed and the export is manual:
 * nobody re-runs the export on a normal build, so without this a hand-edited or
 * truncated file would reach production unchallenged.
 *
 * It also checks the placeholder and location, because an entry missing either
 * is an entry the archive page cannot render.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const GALLERY = join(resolve(process.cwd()), 'content', 'gallery.json');

interface GalleryImage {
  readonly public_id: string;
  readonly width: number;
  readonly height: number;
  readonly location: string;
  readonly captured_at: string | null;
  readonly blur: string;
}

function loadGallery(): GalleryImage[] {
  if (!existsSync(GALLERY)) {
    throw new Error('content/gallery.json is missing -- run `pnpm export:cloudinary`.');
  }
  const parsed = JSON.parse(readFileSync(GALLERY, 'utf8')) as { images?: GalleryImage[] };
  return parsed.images ?? [];
}

const images = loadGallery();

describe('gallery dimensions', () => {
  it('has images to check', () => {
    expect(images.length, 'content/gallery.json holds no images').toBeGreaterThan(0);
  });

  it('gives every image a non-zero width and height', () => {
    const violations: string[] = [];

    for (const image of images) {
      const id = image.public_id ?? '(no public_id)';
      const { width, height } = image;

      if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0) {
        violations.push(`${id}: width is ${JSON.stringify(width)}`);
      }
      if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) {
        violations.push(`${id}: height is ${JSON.stringify(height)}`);
      }
      if (!Number.isInteger(width) || !Number.isInteger(height)) {
        violations.push(`${id}: dimensions must be whole pixels, got ${width}x${height}`);
      }
    }

    expect(
      violations,
      violations.length === 0
        ? ''
        : `Image(s) without usable intrinsic dimensions:\n\n${violations.join('\n')}\n\n` +
            'Every image on this site declares its real width and height. The CLS budget is ' +
            '0.01 and an image without dimensions is the most common way to blow it. These ' +
            'values come from Cloudinary via `pnpm export:cloudinary` -- fix the asset or ' +
            're-run the export. Do not hand-edit content/gallery.json.',
    ).toEqual([]);
  });

  it('gives every image a location and a placeholder', () => {
    const violations: string[] = [];

    for (const image of images) {
      const id = image.public_id ?? '(no public_id)';
      if (typeof image.public_id !== 'string' || image.public_id === '') {
        violations.push('an entry has no public_id');
      }
      if (typeof image.location !== 'string' || image.location.trim() === '') {
        violations.push(`${id}: no location`);
      }
      if (typeof image.blur !== 'string' || !image.blur.startsWith('data:image/')) {
        violations.push(`${id}: no base64 placeholder`);
      }
      if (
        image.captured_at !== null &&
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(image.captured_at)
      ) {
        violations.push(`${id}: captured_at is not an ISO date or null: ${image.captured_at}`);
      }
    }

    expect(
      violations,
      violations.length === 0
        ? ''
        : `Incomplete gallery entr(ies):\n\n${violations.join('\n')}\n\n` +
            'Every entry needs a public_id, a location, and a blur placeholder. captured_at ' +
            'is null when the source photograph carries no EXIF date -- that is expected, but ' +
            'a malformed date is not.',
    ).toEqual([]);
  });

  it('has no duplicate public_ids', () => {
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const image of images) {
      if (seen.has(image.public_id)) duplicates.push(image.public_id);
      seen.add(image.public_id);
    }

    expect(
      duplicates,
      duplicates.length === 0
        ? ''
        : `Duplicate public_id(s): ${duplicates.join(', ')}. Each Cloudinary asset appears once.`,
    ).toEqual([]);
  });

  it('agrees with counts.images', () => {
    // counts.images is the colophon page's photograph count. The extractor reads
    // it from THIS file (see galleryImageCount in scripts/extract-vault.ts), which
    // makes gallery.json the one input the extractor does not also write. That
    // coupling is worth a lock: a re-exported gallery committed without re-running
    // `pnpm extract` would leave a wrong number on a published page.
    const COUNTS = join(resolve(process.cwd()), 'content', 'counts.json');
    expect(existsSync(COUNTS), 'content/counts.json is missing -- run `pnpm extract`.').toBe(true);
    const counts = JSON.parse(readFileSync(COUNTS, 'utf8')) as { images?: number };

    expect(
      counts.images,
      `counts.images is ${counts.images} but content/gallery.json holds ${images.length} ` +
        'image(s). Run `pnpm extract` and commit the result.',
    ).toBe(images.length);
  });

  it('carries no Cloudinary credentials', () => {
    const raw = readFileSync(GALLERY, 'utf8');
    const violations: string[] = [];

    // The cloud name is public -- it is in every delivery URL. The key and
    // secret are not, and must never reach a committed file.
    for (const marker of ['CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'api_secret', 'api_key']) {
      if (raw.includes(marker)) violations.push(`content/gallery.json mentions "${marker}"`);
    }

    expect(
      violations,
      violations.length === 0
        ? ''
        : `${violations.join('\n')}\n\nCredentials live in .env.local and nowhere else.`,
    ).toEqual([]);
  });
});
