/**
 * Cloudinary URL builder -- the one place delivery decisions are made.
 *
 * Quality, format, crop, and DPR are set HERE, not at call sites. A call site
 * that wants a different quality is a call site that has to change this file,
 * which is the point: "quality in one place" is only true if there is no second
 * place to put it.
 *
 * Format strategy: AVIF with a WebP fallback, emitted as two <source> elements
 * by src/components/Image.astro. Not f_auto -- f_auto delegates the choice to
 * Cloudinary's own content negotiation, which works, but makes what the browser
 * actually receives invisible from the codebase and untestable from here.
 * Explicit types mean the markup states the contract.
 *
 * NO GRAYSCALE TRANSFORM for foreground images. The archive shows color on hover and in the lightbox,
 * so the same asset serves both states and the desaturation is a CSS filter
 * (docs/design-addendum.md section 5). Baking e_grayscale into the URL would
 * double the derived assets and make the hover state impossible.
 *
 * The cloud name is public: it appears in every delivery URL a browser
 * requests. The API key and secret are NOT here -- they live in .env.local and
 * are only ever read by scripts/export-cloudinary.ts.
 */

/** Public by construction -- it is in every delivery URL the browser fetches. */
export const CLOUD_NAME = 'dmwjh25cq';

const BASE = `https://res.cloudinary.com/${CLOUD_NAME}/image/upload`;

/**
 * q_auto lets Cloudinary pick a per-image quality from its own perceptual
 * metric. It beats a fixed number on both bytes and appearance across a mixed
 * archive of phone and camera photographs.
 */
const QUALITY = 'q_auto';

/** Delivery formats, most-preferred first. The component emits one <source> each. */
export const FORMATS = ['avif', 'webp'] as const;
export type Format = (typeof FORMATS)[number];

export const MIME_TYPES: Readonly<Record<Format, string>> = {
  avif: 'image/avif',
  webp: 'image/webp',
};

/**
 * The widths actually generated. Each is a derived asset on first request, so
 * this list is deliberately short -- every entry multiplies storage and the
 * first-request latency for a cold image.
 */
export const WIDTHS = [400, 800, 1200, 1600, 2400] as const;

export interface ImageUrlOptions {
  /** Target width in pixels. Height follows the source aspect ratio. */
  readonly width: number;
  readonly format?: Format;
  /** Crop to an exact box. Omit to scale within the width. */
  readonly height?: number;
  readonly titleBand?: boolean;
}

/**
 * A single delivery URL.
 *
 * c_limit means "scale down to fit, never up" -- requesting 2400px of an image
 * that is 1200px wide returns 1200px rather than an upscaled blur. When a
 * height is given the crop becomes c_fill with automatic subject detection.
 */
export function imageUrl(publicId: string, options: ImageUrlOptions): string {
  const { width, format } = options;
  const height = options.titleBand ? Math.min(320, Math.round(width * 0.56)) : options.height;

  const transforms: string[] = [];
  if (height === undefined) {
    transforms.push(`w_${width}`, 'c_limit');
  } else {
    transforms.push(`w_${width}`, `h_${height}`, 'c_fill', 'g_auto');
  }
  // Backgrounds never reveal color. Discard chroma before transfer.
  if (options.titleBand) transforms.push('e_grayscale', width <= 400 ? 'q_15' : 'q_25');
  else transforms.push(QUALITY);
  if (format !== undefined) transforms.push(`f_${format}`);

  const encoded = publicId.split('/').map(encodeURIComponent).join('/');
  return `${BASE}/${transforms.join(',')}/${encoded}`;
}

/**
 * A srcset for one format, capped at the image's intrinsic width.
 *
 * The cap is what stops the browser being offered a 2400w candidate for a
 * 1200px original: Cloudinary would return 1200px for it anyway, so the
 * descriptor would be a lie and the browser could pick it over a genuinely
 * larger candidate.
 */
export function srcSet(publicId: string, format: Format, intrinsicWidth: number, titleBand = false): string {
  const widths = WIDTHS.filter((width) => width <= intrinsicWidth && (!titleBand || width <= 1200));
  // Always offer at least one candidate, even for an image smaller than the
  // narrowest step.
  if (widths.length === 0) widths.push(intrinsicWidth as (typeof WIDTHS)[number]);

  return widths.map((width) => `${imageUrl(publicId, { width, format, titleBand })} ${width}w`).join(', ');
}

/**
 * Named `sizes` presets.
 *
 * These live here rather than at call sites for the same reason quality does:
 * a wrong `sizes` silently downloads the wrong file on every viewport, and it
 * is invisible in review unless there is one list to review.
 */
export const SIZES = {
  /** A full-bleed plate: the viewport, less the container gutter. */
  full: '100vw',
  /** The archive grid: one column on phones, two on tablets, three above. */
  grid: '(max-width: 39.999rem) 100vw, (max-width: 63.999rem) 50vw, 33vw',
  /** A portrait archive tile: one across, then two, then three. */
  archivePortrait: '(max-width: 767px) calc(100vw - 32px), (max-width: 1199px) 50vw, 33vw',
  /** A landscape archive tile: one across, then the width of two portrait tiles. */
  archiveLandscape: '(max-width: 767px) calc(100vw - 32px), (max-width: 1199px) calc(100vw - 32px), 66vw',
  /** A half-width figure inside body text. */
  half: '(max-width: 39.999rem) 100vw, 50vw',
} as const;

export type SizePreset = keyof typeof SIZES;

/**
 * The tiny blurred placeholder for an image, as generated by
 * scripts/export-cloudinary.ts and stored in content/gallery.json.
 *
 * Exposed so a caller that has a public_id but not a gallery entry can still
 * build the same URL. Prefer the committed `blur` field when one exists -- it
 * costs no request at all.
 */
export function blurUrl(publicId: string): string {
  const encoded = publicId.split('/').map(encodeURIComponent).join('/');
  return `${BASE}/w_20,c_fill,e_blur:400,q_30,f_webp/${encoded}`;
}
