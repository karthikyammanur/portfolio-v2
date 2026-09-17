import { isMissingTag, isUnverifiedTag, type Metric } from './schema.ts';
import { omitMetric } from './publication.ts';

/** The cells of a markdown table row, or null if the line is not a row. */
export function tableCells(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return null;
  return trimmed
    .slice(1, -1)
    .split('|')
    .map((cell) => cell.trim());
}

/** A separator row, e.g. |---|---|---|. */
export function isSeparatorRow(cells: readonly string[]): boolean {
  return cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

/**
 * Metrics rows, found by TABLE SHAPE anywhere in the body -- not by heading.
 *
 * ONE note forces this, and it is worth naming precisely, because the obvious
 * "match on the heading first" refactor is a no-op that would make this worse.
 *
 * Across the vault there are 25 metrics tables. Twenty-four sit under
 * "## Results and metrics". The twenty-fifth, in
 * experiences/Community Involvement.md, sits under a LOCATION heading
 * ("## Shirdi Sai Jalaram Mandir, Sugar Land, TX") because that note is
 * organized by place rather than by outcome. Shape-matching reads all 25 with
 * one rule. Heading-matching would need that note as a special case.
 *
 * projects/CT Scan Reconstruction.md is the note usually offered as evidence
 * for heading-matching, and it argues the opposite. It has the heading and
 * writes prose beneath it -- but it has NO metrics table anywhere in the file
 * at all. Its other tables are different shapes entirely (Method/Formula/MATLAB,
 * Method/RMSE/Behavior, Figure/Contents) and are not metrics. So it yields []
 * under either strategy. There is nothing there to rescue; the only way it
 * gains metrics is if someone authors a table in the vault.
 *
 * tests/metrics-reachable.test.ts holds this invariant: every note with a
 * metrics table emits at least one metric.
 *
 * Academic details and non-placement rows are private regardless of their tag.
 * [unverified] and [missing] rows are dropped HERE. See the tag predicates in
 * schema.ts for why the backticked tag, and not a bare domain word, is the key.
 */
export function extractMetrics(body: string): Metric[] {
  const lines = body.split(/\r?\n/);
  const metrics: Metric[] = [];
  let inTable = false;

  for (const line of lines) {
    const cells = tableCells(line);
    if (cells === null) {
      inTable = false;
      continue;
    }

    const [first, second, third] = cells;
    if (
      cells.length === 3 &&
      first?.toLowerCase() === 'item' &&
      second?.toLowerCase() === 'value' &&
      third?.toLowerCase() === 'tag'
    ) {
      inTable = true;
      continue;
    }

    if (!inTable) continue;
    if (isSeparatorRow(cells)) continue;
    if (cells.length !== 3) {
      inTable = false;
      continue;
    }

    const item = first ?? '';
    const value = second ?? '';
    const rawTag = third ?? '';

    // The tag cell is a backticked bracket token, sometimes trailed by prose
    // that sits outside the backticks.
    const tagMatch = /`\[([^\]]+)\]`/.exec(rawTag);
    const tagText = tagMatch?.[1] ?? rawTag.replace(/[`[\]]/g, '').trim();

    if (isUnverifiedTag(tagText) || isMissingTag(tagText)) continue;
    if (item === '' && value === '') continue;
    if (omitMetric(item, value)) continue;

    metrics.push({ item, value, tag: tagText.trim() });
  }

  return metrics;
}
