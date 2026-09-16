# Beyond implementation and QA

Implemented on `main`, based on `1cfad23`. Measurements are against the local production build, not a deployment.

## Changes by file

| File | Change |
| --- | --- |
| `scripts/sync-vault.ts` | Allow `04 Beyond Work.md`; correct the stale comment claiming the private vault is committed. |
| `scripts/beyond.ts` | Extract the hub through named sections, explicit table headers, selected sports rows, and selected paragraphs. Convert the selected author descriptions to first person. |
| `scripts/schema.ts` | Add the strict Beyond output schema, consecutive album ranks, and private-content checks. |
| `scripts/extract-vault.ts` | Generate `beyond.json`, require it on clean clones, and report missing/invalid hub input before writing. Also exclude two newly synced kinds of project bookkeeping. |
| `content/beyond.json` | Generated music, film/TV, reading, games, travel, and languages. No food or gym fields. |
| `content/projects.json` | The required vault sync refreshed nine source-authored statuses from `built` to `shipped`. No other project copy changed. |
| `content/site.json` | Beyond labels and introduction, archive link copy, navigation label, and the design-origin sentence. |
| `src/lib/site.ts` | Validate the new editorial copy; keep the origin separate from the technical lines reused on `/colophon`. |
| `src/pages/beyond.astro` | New static page composed from existing primitives. Labels occupy desktop columns 1–3, content 6–11. Only the ranked albums use an ordered list. |
| `src/components/primitives/Meta.astro` | Allow an `h3` for nested music labels; no style change or new primitive. |
| `src/components/SiteFooter.astro` | Print the origin sentence once in the existing technical-colophon group. |
| `src/lib/navigation.ts` | Replace the Archive navigation destination with Beyond; mark Beyond active on archive and location pages. |
| `src/lib/public-routes.ts` | Add Beyond to the canonical route inventory consumed by the sitemap. |
| `lighthouserc.json` | Add `/beyond/` to the mobile audit matrix. |
| `package.json` | Include the Beyond browser tests in `pnpm shots`; fix the stale `work.spec.ts` path to the renamed `projects.spec.ts`. Dependencies unchanged. |
| `tests/beyond-content.test.ts` | Exercise the mixed hub shape, private-section omission, malformed inputs, generated ranking, route inventory, and exactly-once colophon placement on every built page. |
| `tests/beyond-exclusions.test.ts` | Scan every generated JSON and built HTML page, including rendered contact, for the three forbidden terms. |
| `tests/e2e/beyond.spec.ts` | Six viewport/register cases covering content, numbering, keyboard archive navigation, active navigation, theme persistence, sourced copy, console errors, overflow, axe, CLS, screenshots, and script equality. |
| `tests/vault-allowlist.test.ts` | Accept the fifth hub note while retaining the private-directory boundary. |
| `tests/site-content.test.ts` | Assert the revised navigation ancestry. |
| `tests/e2e-shell/shell.spec.ts` | Exercise Beyond and archive ancestry through the shared shell. |
| `tests/projects-content.test.ts` | Reject source provenance headings and tailoring timestamps from public project prose. |
| `AGENTS.md`, `CLAUDE.md` | Document the ninth route family and the Beyond projection boundary. |
| `docs/reference/beyond/*.png` | Six new full-page screenshots, linked below. |
| `docs/reference/beyond/lighthouse.json` | Measured results from all three mobile Lighthouse runs. |
| `docs/beyond-report.md` | File-by-file changes, screenshots, privacy proof, measurements, and decisions. |
| Other changed files under `docs/reference/` | Refreshed existing-route screenshots reflecting the shared navigation and colophon changes. |

## Screenshots

| Width | Paper | Plate |
| --- | --- | --- |
| 375 | [Mobile](reference/beyond/mobile-paper.png) | [Mobile](reference/beyond/mobile-plate.png) |
| 768 | [Tablet](reference/beyond/tablet-paper.png) | [Tablet](reference/beyond/tablet-plate.png) |
| 1440 | [Desktop](reference/beyond/desktop-paper.png) | [Desktop](reference/beyond/desktop-plate.png) |

All six were visually reviewed. The page uses Band's existing spacing and adds no client JavaScript, dependency, image, or design token.

## Exclusion gate: intentional failure, then pass

Before acceptance testing, a temporary generated JSON canary and a temporary built HTML canary each contained `pineapple kiwi leaner`. Running the exclusion test failed with six findings:

```text
content/privacy-canary.json: pineapple
content/privacy-canary.json: kiwi
content/privacy-canary.json: leaner
dist/client/privacy-canary.html: pineapple
dist/client/privacy-canary.html: kiwi
dist/client/privacy-canary.html: leaner
```

Both probes were removed. The same unchanged test then passed against the actual output. The parser tests also prove that changing the food section or gym detail cannot change the output, and that unknown sports rows, source annotations, and community cross-links are absent. JSON escapes are decoded before scanning. The source note remains gitignored.

## Colophon

> The two-register design takes its starting point from The Weeknd's House of Balloons.

This replaces the previous “After The Weeknd's Trilogy” copy. It appears once per page, in the shared footer's existing colophon band. The separate technical group on `/colophon` does not repeat it. A built-output test checks every canonical page, including the server-rendered contact page.

## Extraction decisions

The hub did need a different shape from the project and experience records. A focused parser reads the two tables and the named prose/list sections; it does not send the whole note through a generic Markdown renderer. Table headers, required sports rows, required paragraph prefixes, and consecutive album ranks are validated. Changed or incomplete source shapes stop extraction instead of producing a partial page.

Food is never selected. The gym row has no output field. The old design paragraph is not selected, while TRON remains in the film list as a taste. The archive's inventory stays in its existing gallery data rather than being duplicated from the hub.

One correction to the brief: the actual note ranks **Dawn FM second and Trilogy third**. The page follows the note. No other design disagreement or uncovered visual decision was needed.

The vault sync also brought in newer project notes. The generated diff retains their nine status changes, but two internal provenance/tailoring paragraphs were prevented from publishing. Existing user-owned `images/` files were left untouched.

## Measurements

The six Beyond browser cases passed axe with no suppressed rules and measured CLS **0.000**. Theme selection survived reload, the archive link worked by keyboard, and Beyond stayed active on the archive.

Beyond's two inline scripts are byte-for-byte equal to the ordinary `/projects` shell scripts: **1,484 raw bytes, 685 bytes gzipped**. No new script was introduced.

`pnpm verify` exited **0**: 302 unit tests, 148 browser tests, and 18 shell tests passed. The two existing archive checks scoped to mobile remain skipped for tablet and desktop. The site-wide JavaScript budget remains **1.92 KB gzipped**; Beyond uses the same **0.67 KB** as the ordinary shell.

During verification, the new theme test initially reloaded before the asynchronous view transition applied the choice. It now waits for the selected theme and persisted value before testing reload. An existing desktop contact test also timed out once; it passed unchanged in isolation with tracing and in the subsequent complete run. No assertion, timeout, axe rule, or gate was weakened.

`pnpm shots` exited **0**: 115 production-page checks and 31 styleguide checks passed, with two existing viewport-specific skips in each matrix.

`pnpm lh --collect.url=http://localhost:4323/beyond/` exited **0**, using the repository's mobile simulated-throttling configuration at 375 × 812. All three runs passed the pessimistic assertions:

| Run | Performance | Accessibility | LCP (ms) | CLS | TBT (ms) |
| --- | --- | --- | --- | --- | --- |
| 1 | 100 | 100 | 1059.010 | 0.000 | 35.995 |
| 2 | 100 | 100 | 1054.866 | 0.000 | 0.000 |
| 3 | 100 | 100 | 1054.616 | 0.000 | 0.000 |

Each run transferred 43,115 bytes on the first view and recorded no failed image requests. [Machine-readable measurements](reference/beyond/lighthouse.json) preserve the unrounded values and source report filenames. These are local production-build results; no deployment, DNS change, or live-form acceptance is claimed by this report.
