/**
 * The two inline marks a project's "## On the site" text keeps: **bold** and
 * `code`. Split into segments so the page renders elements, never raw HTML.
 * An unmatched marker stays literal text.
 */
export interface InlineSegment {
  readonly kind: 'text' | 'strong' | 'code';
  readonly text: string;
}

export function inlineSegments(source: string): InlineSegment[] {
  const out: InlineSegment[] = [];
  const pattern = /\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    if (match.index > last) out.push({ kind: 'text', text: source.slice(last, match.index) });
    if (match[1] !== undefined) out.push({ kind: 'strong', text: match[1] });
    else out.push({ kind: 'code', text: match[2] ?? '' });
    last = match.index + match[0].length;
  }
  if (last < source.length) out.push({ kind: 'text', text: source.slice(last) });
  return out;
}

/** The text a reader sees, marks removed. */
export function inlinePlain(source: string): string {
  return inlineSegments(source).map((segment) => segment.text).join('');
}

/**
 * Hyphenated codes such as "ICD-10" split into runs, so a title can keep each
 * code on one line instead of breaking it at the hyphen. A code is a run of
 * capitals, a hyphen, then digits.
 */
export function codeRuns(source: string): { readonly text: string; readonly code: boolean }[] {
  const out: { text: string; code: boolean }[] = [];
  let last = 0;
  for (const match of source.matchAll(/\b[A-Z]{2,}\d*-\d+\b/g)) {
    if (match.index > last) out.push({ text: source.slice(last, match.index), code: false });
    out.push({ text: match[0], code: true });
    last = match.index + match[0].length;
  }
  if (last < source.length) out.push({ text: source.slice(last), code: false });
  return out;
}
