export interface GalleryImage {
  readonly public_id: string;
  readonly width: number;
  readonly height: number;
  readonly location: string;
  readonly captured_at: string | null;
  readonly blur: string;
}

export interface ArchiveLocation {
  readonly slug: string;
  readonly label: string;
  readonly count: number;
  readonly images: readonly GalleryImage[];
  readonly representative: GalleryImage;
}

export interface ArchiveSpan {
  readonly columns: number;
  readonly rows: number;
}

export interface ArchiveSpans {
  readonly base: ArchiveSpan;
  readonly md: ArchiveSpan;
  readonly wide: ArchiveSpan;
}

export function archiveSizePreset(image: Pick<GalleryImage, 'width' | 'height'>) {
  return image.width > image.height ? 'archiveLandscape' as const : 'archivePortrait' as const;
}

/** Display formatting only; the location itself remains owned by gallery.json. */
export function displayLocation(slug: string): string {
  return slug
    .split('-')
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(' ');
}

/**
 * Preserve the committed order inside a location. Location order is editorial:
 * the fullest boxes in the archive come first, with a stable slug tie-break.
 */
export function groupGallery(images: readonly GalleryImage[]): ArchiveLocation[] {
  const groups = new Map<string, GalleryImage[]>();
  for (const image of images) {
    const group = groups.get(image.location) ?? [];
    group.push(image);
    groups.set(image.location, group);
  }

  return [...groups].map(([slug, grouped]) => {
    const representative = grouped[0];
    if (representative === undefined) throw new Error(`Archive location "${slug}" is empty.`);
    return { slug, label: displayLocation(slug), count: grouped.length, images: grouped, representative };
  }).sort((a, b) => b.images.length - a.images.length || a.slug.localeCompare(b.slug));
}

/**
 * The archive grid uses the same 4 / 8 / 12 vocabulary as Container. Phones
 * show one complete photograph per row; larger registers let a landscape use
 * two portrait widths. Rows are proportional units used by dense placement.
 */
export function archiveSpans(image: Pick<GalleryImage, 'width' | 'height'>): ArchiveSpans {
  const ratio = image.width / image.height;
  if (!Number.isFinite(ratio) || image.width <= 0 || image.height <= 0) {
    throw new Error(`Archive span requires positive dimensions, got ${image.width}x${image.height}.`);
  }
  const largerColumns = ratio > 1 ? 8 : 4;
  const span = (columns: number): ArchiveSpan => ({
    columns,
    rows: Math.max(1, Math.ceil(columns / ratio)),
  });
  return { base: span(4), md: span(largerColumns), wide: span(largerColumns) };
}

export function archiveDate(capturedAt: string | null, unknown: string): string {
  return capturedAt === null ? unknown : capturedAt.slice(0, 10).replaceAll('-', '.');
}

export function locationCount(
  template: string,
  location: Pick<ArchiveLocation, 'label' | 'count'>,
): string {
  return template
    .replace('{location}', location.label)
    .replace('{count}', String(location.count));
}

export function imageCaption(
  template: string,
  image: GalleryImage,
  unknownDate: string,
): string {
  return template
    .replace('{location}', displayLocation(image.location))
    .replace('{date}', archiveDate(image.captured_at, unknownDate))
    .replace('{id}', image.public_id);
}
