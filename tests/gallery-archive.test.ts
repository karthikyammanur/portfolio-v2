import { describe, expect, it } from 'vitest';
import gallery from '../content/gallery.json';
import {
  archiveDate,
  archiveSpans,
  groupGallery,
  imageCaption,
  locationCount,
} from '../src/lib/gallery.ts';

const expectedCounts = new Map([
  ['dallas', 57],
  ['houston', 42],
  ['vegas', 34],
  ['boston', 24],
  ['cozumel-cruise', 17],
  ['san-antonio', 11],
  ['austin', 6],
  ['san-diego', 6],
  ['galveston', 4],
]);

describe('archive grouping', () => {
  const locations = groupGallery(gallery.images);

  it('places all 201 records exactly once across the nine expected locations', () => {
    expect(locations).toHaveLength(9);
    expect(locations.map(({ slug }) => slug)).toEqual([...expectedCounts.keys()]);
    expect(locations.map(({ slug, images }) => [slug, images.length])).toEqual([...expectedCounts]);
    const ids = locations.flatMap(({ images }) => images.map(({ public_id }) => public_id));
    expect(ids).toHaveLength(201);
    expect(new Set(ids)).toHaveLength(201);
    expect(new Set(ids)).toEqual(new Set(gallery.images.map(({ public_id }) => public_id)));
  });

  it('preserves source order within a group and uses its first image as representative', () => {
    for (const location of locations) {
      const source = gallery.images.filter(({ location: slug }) => slug === location.slug);
      expect(location.images).toEqual(source);
      expect(location.representative).toEqual(source[0]);
    }
  });

  it('computes deterministic positive spans from aspect ratio', () => {
    for (const image of gallery.images) {
      const spans = archiveSpans(image);
      expect(spans).toEqual(archiveSpans(image));
      for (const span of Object.values(spans)) {
        expect(span.columns).toBeGreaterThan(0);
        expect(span.rows).toBe(Math.ceil(span.columns / (image.width / image.height)));
      }
      expect(spans.base.columns).toBe(4);
      expect(spans.md.columns).toBe(image.width > image.height ? 8 : 4);
      expect(spans.wide).toEqual(spans.md);
    }
  });

  it('formats counts, dates, and the null-date fallback from JSON-owned templates', () => {
    const location = locations[0]!;
    const dated = gallery.images.find(({ captured_at }) => captured_at !== null)!;
    const undated = gallery.images.find(({ captured_at }) => captured_at === null)!;
    expect(locationCount('{location} / {count} photographs', location)).toBe('Dallas / 57 photographs');
    expect(archiveDate(dated.captured_at, 'Date unknown')).toMatch(/^\d{4}\.\d{2}\.\d{2}$/);
    expect(archiveDate(null, 'Date unknown')).toBe('Date unknown');
    expect(imageCaption('{location} / {date} / {id}', undated, 'Date unknown'))
      .toContain(' / Date unknown / ');
  });
});
