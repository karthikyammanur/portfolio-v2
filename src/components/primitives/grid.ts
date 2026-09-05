/**
 * Grid placement. The shared vocabulary every primitive uses to put itself on
 * the Container grid.
 *
 * Why a module and not a component: the `Span` type has to be importable and
 * type-checked at every call site. A page that writes `span={{ md: [6, 12] }}`
 * and forgets `base` must fail `pnpm typecheck`, not render a broken phone
 * layout that nobody looks at.
 *
 * Why custom properties and not Tailwind classes: the values are per-call-site
 * and dynamic. Tailwind cannot generate `col-start-N` for a runtime N, and
 * safelisting every combination of twelve start lines by twelve end lines by
 * three breakpoints is worse than six custom properties.
 *
 * Nothing here emits a color, so this file has no interaction with the color
 * gate. It emits integers.
 */

/**
 * A pair of CSS grid line numbers, `[start, end)`. Line numbers, not counts:
 * `[2, 6]` starts at line 2 and ends at line 6, occupying four columns. `-1`
 * is the last line, so `[12, -1]` is the final column whatever the count.
 */
export type Placement = readonly [start: number, end: number];

/**
 * A placement at each of the three column counts.
 *
 * `base` IS REQUIRED, and that is the whole point of this type. The design
 * system's rejection checklist item 12 fails a build whose "mobile view is a
 * plain single-column stack with no asymmetry". Making the four-column
 * placement mandatory is the type-level defense: you cannot write a component
 * that places itself on desktop and lets mobile fall back to a stack, because
 * that code does not compile.
 *
 * There is deliberately no single-tuple shorthand. `span={[6, 12]}` reads as
 * "put this in columns 6 to 12" and would silently mean "at every width",
 * which is exactly how the mobile layout gets skipped.
 */
export interface Span {
  /** 4-column grid, below 768px. Required. */
  readonly base: Placement;
  /** 8-column grid, 768px and up. Defaults to `base`. */
  readonly md?: Placement;
  /** 12-column grid, 1200px and up. Defaults to `md`, then `base`. */
  readonly wide?: Placement;
}

/** The column count at each breakpoint. design-system.md section 4. */
export const COLUMNS = { base: 4, md: 8, wide: 12 } as const;

/** The breakpoints themselves, in px. Mirrored by the media queries in Container.astro. */
export const BREAKPOINTS = { md: 768, wide: 1200 } as const;

function isPlacement(value: Placement): boolean {
  const [start, end] = value;
  return Number.isInteger(start) && Number.isInteger(end) && start >= 1 && (end >= 1 || end === -1);
}

/**
 * Turn a `Span` into the inline custom properties the primitives' scoped CSS
 * reads. Returns `undefined` for an absent span so the caller can spread it
 * into `style={...}` without emitting an empty attribute.
 *
 * Each tier falls back to the one below it, so `{ base: [1, 5] }` alone is a
 * complete, valid span that holds at all three widths.
 */
export function gridStyle(span?: Span): string | undefined {
  if (span === undefined) return undefined;

  const { base, md, wide } = span;

  // The guard exists for the same reason <Image>'s does: TypeScript cannot see
  // a value that arrived from JSON or through an `any`. A zero or fractional
  // grid line silently collapses an element to nothing, which is a layout bug
  // that survives review because the element is invisible rather than wrong.
  for (const [name, value] of [
    ['base', base],
    ['md', md],
    ['wide', wide],
  ] as const) {
    if (value !== undefined && !isPlacement(value)) {
      throw new Error(
        `gridStyle: span.${name} must be two integers [start, end] with start >= 1 and ` +
          `end >= 1 or -1, got [${String(value[0])}, ${String(value[1])}].`,
      );
    }
  }

  const mdSpan = md ?? base;
  const wideSpan = wide ?? mdSpan;

  return (
    `--cs:${base[0]};--ce:${base[1]};` +
    `--cs-md:${mdSpan[0]};--ce-md:${mdSpan[1]};` +
    `--cs-wide:${wideSpan[0]};--ce-wide:${wideSpan[1]}`
  );
}
