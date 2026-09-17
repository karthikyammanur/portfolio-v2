import type { ImageMetadata } from 'astro';

// Vite discovers the actual files. There is no authored slug-to-path registry.
const images = import.meta.glob<{ default: ImageMetadata }>(
  '../assets/{projects,experiences,albums,posters}/*.{jpg,jpeg,png,webp,avif}', { eager: true },
);

export function localImage(kind: 'projects' | 'experiences' | 'albums' | 'posters', slug: string): ImageMetadata | undefined {
  const stem = `../assets/${kind}/${slug}.`;
  const matches = Object.entries(images).filter(([path]) => path.startsWith(stem));
  if (matches.length > 1) throw new Error(`Multiple local images for ${kind}/${slug}`);
  return matches[0]?.[1].default;
}
