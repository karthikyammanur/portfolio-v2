import gallery from '../../content/gallery.json';
import projects from '../../content/projects.json';
import { groupGallery } from './gallery.ts';

/** Every canonical HTML route published by the static build. */
export const publicRoutes = [
  '/',
  '/projects',
  ...projects.projects.map((project) => `/projects/${project.slug}`),
  '/experience',
  '/hackathons',
  '/beyond',
  '/archive',
  ...groupGallery(gallery.images).map((location) => `/archive/${location.slug}`),
  '/contact',
  '/colophon',
] as const;
