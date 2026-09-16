/** Use the same published destinations as the record's text links. */
export function projectImageHref(project: {
  readonly live_url: string | null;
  readonly demo_video: string | null;
  readonly repo: string | null;
}): string | undefined {
  return project.live_url ?? project.demo_video ?? project.repo ?? undefined;
}
