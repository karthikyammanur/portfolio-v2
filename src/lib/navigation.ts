/** Routing structure; portfolio facts never live here. */
import { site } from './site.ts';

export const navigation = [
  { href: '/projects', label: site.shell.navigation.work },
  { href: '/experience', label: site.shell.navigation.experience },
  { href: '/hackathons', label: site.shell.navigation.hackathons },
  { href: '/beyond', label: site.shell.navigation.beyond },
  { href: '/contact', label: site.shell.navigation.contact },
] as const;

export function currentNavigation(pathname: string): string | undefined {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path.startsWith('/projects/')) return '/projects';
  if (path === '/archive' || path.startsWith('/archive/')) return '/beyond';
  return navigation.find((item) => item.href === path)?.href;
}
