# Homepage conformance and shared-shell corrections

Implemented 2026-09-07. This report supersedes the shell-layout caveat in the [previous homepage report](homepage-public-projection-report.md); its original red-test evidence and public-projection audit remain historical records.

## Result

- Header metadata is adjacent in three groups at 768px and 1440px, stacked at 375px. Navigation and exposure remain beneath it in the right-hand region.
- Header and footer use named `Band` rhythms. Header top/bottom: 24/24px mobile and 32/24px tablet/desktop. Footer: 48px mobile and 64px tablet/desktop.
- Visible and accessible shell labels now come from site JSON. Palette values still derive from the token parser.
- Homepage composition, five selected projects, honest CUDA stage, archive plate, and approved typography remain unchanged.
- No new primitive, dependency, token value, portfolio schema, vault edit, client JavaScript, or deployment.

## Diff by file

These are the changes in this conformance task, not all changes in the already-dirty worktree. The [earlier report](homepage-public-projection-report.md#diff-by-file-this-follow-up) describes the original homepage implementation.

| File | Change |
| --- | --- |
| `content/site.json` | Adds strict shell copy: group labels, navigation labels, exposure legend/stops, external-link accessibility description, colophon link, and palette templates. |
| `src/lib/site.ts` | Validates the shell copy with the existing factual boundary, rejects unknown keys, and requires exactly one stock and ink placeholder in each palette template. Literal hex values are rejected. |
| `src/lib/navigation.ts` | Route matching stays in code; labels now resolve from JSON. |
| `src/components/SiteHeader.astro` | Compact header rhythm and nested Container for three adjacent metadata groups; JSON labels and navigation accessible name. |
| `src/components/SiteFooter.astro` | Compact footer rhythm; JSON group/link labels and palette templates with token-derived substitutions. Five headline stack lines and the instrument slot are preserved. |
| `src/components/ExposureControl.astro` | Build-time JSON labels only. The client script and styling are unchanged. |
| `src/components/primitives/Band.astro` | Adds `header` and `footer` rhythm variants using existing spacing tokens. Section padding remains centralized. |
| `src/components/primitives/Control.astro` | External-link accessible description comes from JSON. Target and focus styling are unchanged. |
| `src/components/primitives/IndexRow.astro` | Uses the same JSON external-link description; row rendering and primary stacks are unchanged. |
| `tests/home-copy.test.ts` | New Astro-parser gate rejects literal visible/accessibility template copy in the homepage, layout, and all components. Negative fixtures exercise text, attributes, and expression literals. |
| `tests/e2e/content-copy.ts` | New rendered-text provenance check, including hidden descriptions, heading names, image alt text, and document title. Explicitly permits JSON-derived formatting and token-derived palette values. |
| `tests/e2e/home.spec.ts` | Runs the rendered-copy check in all six viewport/register combinations. |
| `tests/e2e-shell/shell.spec.ts` | Asserts adjacent metadata geometry, mobile stacking, name/metadata placements, navigation/exposure order, and exact shell padding. Retains axe, 44px targets, route markers, palettes, and script hashes. |
| `tests/site-content.test.ts` | Adds invalid palette-template, unknown-key, empty-label, and portfolio-claim fixtures for shell copy. |
| `CLAUDE.md` | Documents JSON-owned shell labels and named Band chrome rhythms. |
| `docs/homepage-public-projection-report.md` | Links to this follow-up without deleting historical test evidence. |
| `docs/reference/index/{mobile,tablet,desktop}-{paper,plate}.png` | Six refreshed homepage captures. |
| `docs/reference/shell/{mobile,tablet,desktop}-{paper,plate}.png` | Six refreshed isolated shell captures. |
| `docs/reference/styleguide/{mobile,tablet,desktop}-{paper,plate}.png` | Six refreshed styleguide captures. |
| `docs/reference/index/mockup-{paper,plate}.png` | Rendered approved 1440px artboards for visual comparison. Only the export runtime and font transport were replaced; the mockup's layout, copy, styles, and linked photograph were retained. |
| `docs/reference/index/comparison.html` | Side-by-side reference/implementation viewer, documentation only. |
| `docs/reference/index/lighthouse/*2026_09_07_06_1*.report.{html,json}` | Three fresh mobile audit reports. Audit JSON is unmodified; generated HTML has trailing whitespace normalized for commit. |
| `docs/homepage-conformance-report.md` | This handoff. |

## Six homepage screenshots

| Width | Paper | Plate |
| --- | --- | --- |
| 375 | [Paper](reference/index/mobile-paper.png) | [Plate](reference/index/mobile-plate.png) |
| 768 | [Paper](reference/index/tablet-paper.png) | [Plate](reference/index/tablet-plate.png) |
| 1440 | [Paper](reference/index/desktop-paper.png) | [Plate](reference/index/desktop-plate.png) |

All six were visually reviewed. The image is decoded, not just its blur placeholder. There is no horizontal overflow or resting cyan/red aberration. Paper and Plate use the same layout. [Side-by-side desktop comparison](reference/index/comparison.html).

## Verification

`pnpm verify` exits 0:

- Extraction: no generated files changed; 18 curated / 0 fallback, 184 archive images.
- Lint and typecheck: pass; two existing hints in the vendored mockup runtime, no errors or warnings.
- 183 unit tests across 23 files pass.
- Rendered serif/hero ownership gates pass.
- 48 production browser tests pass, including no-flash in both directions, storage exceptions, keyboard traversal, reduced motion, touch, copy provenance, axe, and zero CLS.
- 18 isolated shell tests pass, including responsive geometry and exact pre-shell script hashes.
- JavaScript budget passes.

`pnpm shots` exits 0: 15 homepage checks and 30 styleguide checks. Axe reports zero violations with no exclusions. Browser layout-shift observation measures 0.000 through font/image loading, decoding, and scrolling at all six configurations.

`pnpm lh` exits 0. Three local production audits use mobile emulation at 375x812 and simulated mobile throttling, not desktop scoring or deployed field data:

| Run | Performance | Accessibility | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: |
| [1](reference/index/lighthouse/localhost-index_html-2026_09_07_06_12_59.report.html) | 100 | 100 | 1207.16ms | 0.000 | 0ms |
| [2](reference/index/lighthouse/localhost-index_html-2026_09_07_06_13_12.report.html) | 100 | 100 | 1134.44ms | 0.000 | 23.45ms |
| [3](reference/index/lighthouse/localhost-index_html-2026_09_07_06_13_24.report.html) | 100 | 100 | 1133.00ms | 0.000 | 0ms |

Median LCP is 1134.44ms. One run exceeds the repository's 1200ms LCP threshold by 7.16ms; the existing three-run LHCI aggregation passes. That result is retained, not hidden by rerunning or weakening the configuration.

## Client JavaScript

```text
Client JS budget (gzipped, measured off disk)
---------------------------------------------
  ok      0.67 KB   0 asset(s)  /index.html
---------------------------------------------
  Pages:       1
  Per page:    15.00 KB limit
  Site total:  0.67 KB / 40.00 KB limit  (0 unique asset(s) + 2 unique inline script(s))
```

Homepage addition over shell: **0.00 KB**. The only production page remains `/`; record routes belong to the later task. Both production script bodies and every isolated fixture match the pre-shell baseline:

- Bootstrap: `45364dfa5e1b20d4b0c48695b2e4d8c5d90596a5d076115e44a23d29c0dbda74`
- Exposure: `6169d7776ffc509f283875a8880cdf41b42330fe383fd2162dfe51782b4d88c2`

## Image and copy decisions

Retained **IMG_4992**, 4032x3024, from the real archive. Birds against layered clouds give the index a quiet, high-contrast interruption that survives both grayscale register filters. The narrow crops also show water; no location, date, project, or laboratory connection is invented.

- Caption: **Fig. 01 / Birds beneath an overcast sky**.
- Alt text: **Birds in flight beneath layered clouds.**
- Every authored homepage/shell string is now sourced from JSON, including accessible descriptions. No string required a hardcoded prose exception.
- Numeric enumeration, counts, years, separators, and decorative glyphs remain formatting. The palette labels are JSON templates; the values come from `tokens.ts` as explicitly required.
- Current still states **CUDA / Reading stage. No kernels written yet.** No accomplishments, metric, award, or project row was added there.

## Mockup differences and disagreements

The shared-header stacking mismatch is corrected. The remaining differences are explicit, not a claim of pixel identity:

- The approved responsive Container measure and type tokens win over the fixed artboard's 64px inset, 152px hero, 15px name, and 18px hero serif. The approved 52px mobile hero floor is unchanged.
- The shared shell includes navigation, exposure, required labeled metadata groups, external-link arrows/descriptions, and 44px targets absent from the older artboard. These make the header/footer taller than the prototype despite their corrected compact padding.
- Approved editorial statement copy, actual project JSON taglines/awards/status, the numeric selected count, September edition, and verbatim direction replace the mockup's superseded prose. Factual copy was not retyped from the artboard.
- The real archive photograph replaces the mockup's honestly labeled placeholder. Its framing changes responsively while retaining intrinsic dimensions.
- Existing within-index dividers remain inset to the Container, unlike the artboard's full-width dividers; the selected Band retains its tokenized end spacing. These existing primitive details were preserved under the approved plan, rather than silently widening this correction.
- The responsive tablet/mobile composition follows the approved primitives; the bundle supplies only fixed desktop artboards.
- The addendum's Current band supersedes the original design document's Research band. Research remains off this page.

No disagreement with the approved implementation plan. No vault content was synced or rewritten, no portfolio schema changed, and no exposure behavior was altered. Previously reported internal prose in other portfolio records remains a separate editorial task before those record pages ship.
