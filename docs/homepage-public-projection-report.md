# Homepage, HeroTitle, and public projection report

Follow-up: [homepage conformance and shared-shell corrections](homepage-conformance-report.md) supersedes the shell-layout caveat and verification totals below. The original failure evidence here is retained.

Status: public-projection/shell fix and homepage implementation complete. The mobile hero floor was approved and changed to 52px on 2026-09-07.

## Verification status

The final `pnpm verify` exits **0**, including the strict three-visible-lines check at 375px in both registers. No assertion was removed or suppressed.

The final run has:

- Extraction: 18 curated / 0 fallback; five ordered selections and eleven featured flags preserved.
- Lint and typecheck: pass (two existing hints in the vendored mockup JavaScript).
- Unit tests: 162 pass across 22 files, including projection leaks and deliberate duplicate-hero/aberration fixtures.
- Production rendered serif/hero gates: pass.
- Production browser tests: all 48 pass, including both formerly failing mobile line-count checks.
- Shell suite: all 18 pass, including axe in six viewport/register combinations and exact pre-shell script hashes.
- Styleguide suite: 30 pass, including a cold startup after the harness correction.
- `pnpm shots`: exits 0; 15 homepage checks and 30 styleguide checks, with all six homepage captures regenerated.
- Lighthouse mobile: three successful runs, all assertions enabled and passing.
- `git diff --check`: clean.

The original measured mobile conflict, retained as regression evidence:

```text
Error: {"lines":4,"width":343,"firstLineWidth":395.05523681640625,"fontSize":"64px"}

expect(received).toBe(expected) // Object.is equality

Expected: 3
Received: 4
```

The old `--text-hero: clamp(4rem, 10vw, 12rem)` minimum was too large for the first authored line. With explicit approval, only the minimum changed to `3.25rem` (52px), retaining the viewport scaling and maximum. The first line now fits the 343px grid, and the browser tests confirm exactly three visible lines at all three widths in both registers.

The keyboard traversal test now establishes an explicit initial Paper state and waits for the document's `data-theme` commit between arrow-key reversals. Native radio checked state changes before the asynchronous View Transition callback; testing only that native state allowed the test to reverse direction before the first commit. No client code was changed. Extremely rapid reversals before a queued commit remain an existing exposure-control behavior to review separately; this token approval does not broaden authority to change that handler.

## Diff by file, this follow-up

The worktree already contained the preceding shared-shell implementation. This list describes additions/changes from this follow-up, not a claim that all pre-existing dirty files were created here.

| File | Change |
| --- | --- |
| `scripts/schema.ts` | Profile output now requires five `display_*` fields and exactly five nonempty `stack_headline` strings. Removes raw name, education, and location fields from the public profile contract. |
| `scripts/extract-vault.ts` | Explicit public-projection allowlist from Main frontmatter; no fallback to reference tables. Retains the existing email/link allowlist. |
| `content/profile.json` | Regenerated public display fields and five grouped technology lines. No legal name, default annotation, residence prose, or family-home prose. |
| `content/vault/` (ignored) | Requested re-sync: 19 notes copied, 12 unchanged, zero deleted. Reapplied 34 previously approved standalone metric-placeholder corrections overwritten by the external source. |
| `src/components/SiteHeader.astro` | Reads display name, role, graduation, location and relocation exclusively from their public projection fields. |
| `src/components/SiteFooter.astro` | Uses only the five headline stack lines, not the full skills inventory. Adds the brief 2.3 note for `/experience`. |
| `src/components/primitives/HeroTitle.astro` | New approved primitive: one h1, three authored lines, explicit sentence accessible name, aria-hidden visual/data-text copies, token styling, responsive placement, CSS-only hover artifacts disabled on touch/reduced motion. |
| `src/styles/tokens.css` | Explicitly approved hero minimum lowered from 4rem to 3.25rem; 10vw scaling and 12rem maximum unchanged. |
| `src/components/primitives/Container.astro` | Validated native ordered-list `start` support for continuing the selected index after the plate. |
| `src/components/primitives/IndexRow.astro` | Optional heading level (h2 on the homepage), within-index divider, desktop grid-row specificity repair. The latter fixes descriptions remaining on row two despite the desktop reset. |
| `src/pages/index.astro` | Composes hero, statement, five field-selected rows, one archive plate after row 03, and Current from existing primitives and Base. No page-owned shell or client script. |
| `content/site.json` | Adds explicit index labels and the archive-plate selection/caption/alt. Retains the already-approved hero, subline, and editorial statement copy. |
| `src/lib/site.ts` | Strict validation for those site UI labels and a real gallery ID; caption and alt still pass the editorial-prose boundary. |
| `scripts/check-serif.ts` | Extends the existing production HTML gate with at-most-one hero and hover-aberration checks, valid hero structure, and rejection of stray aberration markers. |
| `tests/public-projection.test.ts` | Recursive top-level content JSON leak test; representative negative fixtures; required public fields, five stack lines, and no legacy raw profile keys. |
| `tests/hero-ownership.test.ts` | Source-level artifact ownership: only HeroTitle, activation-only Rule, and the token definitions may reference artifact colors. |
| `tests/serif-gate.test.ts` | Real subprocess failures for duplicate heroes, duplicate hover aberrations, and stray aberration ownership. |
| `tests/fixtures/two-heroes.html` | Deliberately invalid duplicate hero/hover fixture. |
| `tests/fixtures/stray-aberration.html` | Deliberately invalid hover owner fixture. |
| `tests/e2e/home.spec.ts` | Both registers/three widths; accessible sentence and snapshot, line count, no duplicate hero/serif/artifacts, selection order and links, primary stacks, desktop alignment, intrinsic image dimensions, plate position, no overflow, measured CLS, axe, touch/reduced motion, full keyboard traversal, screenshots. Waits for document theme commits and actual image decoding rather than certifying an intermediate native-radio or blur-placeholder state. |
| `tests/e2e-shell/shell.spec.ts` | Asserts the public display fields, exactly five footer lines, and no third-person/private shell language. Retains script-body hash checks. |
| `playwright.styleguide.config.ts` | Prevents Astro 7's automatic agent-mode detaching for this test-owned server, so Playwright can manage readiness and cleanup. |
| `lighthouserc.json` | Replaces the old desktop setup and disabled assertions with mobile simulated throttling and enabled performance/accessibility/LCP/zero-CLS/TBT gates. |
| `scripts/lighthouse.ts` | Playwright manages Chrome while unchanged LHCI gathers/scores/asserts. Avoids chrome-launcher's Windows temp-directory deletion race after successful audits. No dependency added. |
| `package.json` | `shots` builds and tests/captures the production homepage before the styleguide; `lh` uses the lifecycle wrapper. |
| `CLAUDE.md` | Public projection policy, HeroTitle ownership, updated shots command, and the brief 2.3 full-inventory note. |
| `docs/reference/shell/{mobile,tablet,desktop}-{paper,plate}.png` | Six fresh shell screenshots. |
| `docs/reference/index/{mobile,tablet,desktop}-{paper,plate}.png` | Six refreshed homepage captures with the approved three-line mobile hero. |
| `docs/reference/styleguide/{mobile,tablet,desktop}-{paper,plate}.png` | Six refreshed styleguide screenshots. |
| `docs/reference/index/lighthouse/*2026_09_07_05_07*.report.{html,json}` | Three final mobile audit reports after the approved token change, HTML and JSON. Earlier 04_48 reports remain as historical evidence. |
| `docs/homepage-public-projection-report.md` | This evidence and handoff. |

`ExposureControl.astro` is unchanged. The only token change is the approved hero minimum. No new dependencies, client JavaScript, commits, or deployment.

## Public-projection leak test: original failing run, verbatim

The test was added and run against the actual old JSON before extraction was changed. Its fixture test passed while the real-output test failed:

```text

 RUN  v4.1.11 C:/Users/coolk/Downloads/portfolio-v2/portfolio-v2

 ❯ tests/public-projection.test.ts (2 tests | 1 failed) 10ms
   × rejects the legal name and internal graduation bookkeeping in all published JSON 8ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  tests/public-projection.test.ts > rejects the legal name and internal graduation bookkeeping in all published JSON
Error: Public projection leaks (2):
content/profile.json.name: Karthik Sai Yammanur
content/profile.json.expected_graduation: May 2028 (default)
 ❯ tests/public-projection.test.ts:20:30
     18|     projectionLeaks(JSON.parse(readFileSync(join('content', file), 'ut…
     19|   );
     20|   if (failures.length) throw new Error(`Public projection leaks (${fai…
       |                              ^
     21| });
     22|

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed (1)
      Tests  1 failed | 1 passed (2)
   Start at  23:32:18
   Duration  279ms (transform 31ms, setup 0ms, import 75ms, tests 10ms, environment 0ms)


```

After re-extraction:

```text
 RUN  v4.1.11 C:/Users/coolk/Downloads/portfolio-v2/portfolio-v2

 Test Files  1 passed (1)
      Tests  3 passed (3)
   Start at  23:50:28
   Duration  375ms (transform 44ms, setup 0ms, import 178ms, tests 12ms, environment 0ms)
```

The correction is not a display-time replacement. Raw private-reference fields no longer exist in `profile.json`. Missing public fields fail schema validation instead of falling back.

The external vault still had the 34 metric em-dash placeholders fixed in the preceding task. Re-sync restored them, so the same source-cell corrections were reapplied locally, preserving their missing tags. The [previous exact source-cell list](phase-1-shell-report.md#source-corrections-to-mirror) remains the mirror checklist. No other vault punctuation was cleaned.

## Fresh shell screenshots

All six were visually reviewed and pass axe with no exclusions. Each has one header/footer and exactly five footer stack lines.

| Width | Paper | Plate |
| --- | --- | --- |
| 375 | [Paper](reference/shell/mobile-paper.png) | [Plate](reference/shell/mobile-plate.png) |
| 768 | [Paper](reference/shell/tablet-paper.png) | [Plate](reference/shell/tablet-plate.png) |
| 1440 | [Paper](reference/shell/desktop-paper.png) | [Plate](reference/shell/desktop-plate.png) |

## Homepage screenshots

These are refreshed implementation captures after approval of the 52px mobile hero floor. The strict visible-line-count test passes in all six configurations. Documented differences from the older fixed mockup remain listed below; pixel identity is not claimed.

| Width | Paper | Plate |
| --- | --- | --- |
| 375 | [Paper](reference/index/mobile-paper.png) | [Plate](reference/index/mobile-plate.png) |
| 768 | [Paper](reference/index/tablet-paper.png) | [Plate](reference/index/tablet-plate.png) |
| 1440 | [Paper](reference/index/desktop-paper.png) | [Plate](reference/index/desktop-plate.png) |

## Lighthouse mobile and client JavaScript

Local production HTML, 375x812 mobile emulation, simulated mobile throttling; three runs. These are local measurements, not deployed-origin field data.

| Run | Performance | Accessibility | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: |
| [1](reference/index/lighthouse/localhost-index_html-2026_09_07_05_07_35.report.html) | 100 | 100 | 1129.59ms | 0.000 | 0ms |
| [2](reference/index/lighthouse/localhost-index_html-2026_09_07_05_07_47.report.html) | 100 | 100 | 1132.07ms | 0.000 | 14.62ms |
| [3](reference/index/lighthouse/localhost-index_html-2026_09_07_05_07_58.report.html) | 100 | 100 | 1131.73ms | 0.000 | 0ms |

The independent browser layout-shift observer also measured zero through font loading, image loading/decoding, scrolling to the plate, and returning to the top in all six final captures. Keyboard traversal reached every homepage link and both radio choices with the required visible focus outline. Axe had zero violations and no exclusions.

```text
Client JS budget (gzipped, measured off disk)
---------------------------------------------
  ok      0.67 KB   0 asset(s)  /index.html
---------------------------------------------
  Pages:       1
  Per page:    15.00 KB limit
  Site total:  0.67 KB / 40.00 KB limit  (0 unique asset(s) + 2 unique inline script(s))
```

Homepage addition over shell: **0.00 KB**. HeroTitle addition: **0.00 KB**. Both existing script bodies match the pre-shell SHA-256 baselines in production and every isolated shell fixture:

- Bootstrap: `45364dfa5e1b20d4b0c48695b2e4d8c5d90596a5d076115e44a23d29c0dbda74`
- Exposure handler: `6169d7776ffc509f283875a8880cdf41b42330fe383fd2162dfe51782b4d88c2`

## Archive plate decision

Selected `IMG_4992`, 4032x3024, from `gallery.json`. I inspected six landscape previews, then chose the birds/clouds photograph for its layered tonal structure and quiet interruption of the text index. It needs no fabricated connection to a project, machine, or lab.

Caption: **Fig. 01 / Birds beneath an overcast sky**.

Alt: **Birds in flight beneath layered clouds.**

The center crop keeps birds and cloud structure at all three widths. The narrow versions also include the water. The caption deliberately does not claim a named beach, building, date, or work context. Intrinsic dimensions are passed through ImagePlate to the existing responsive image component.

## Other internal vault language already reaching public JSON

These findings are recorded for editorial projection work before briefs 2.2 and 2.3. I did not silently rewrite facts, invent public summaries, or erase confidence caveats.

| Public field (record slug where applicable) | Issue |
| --- | --- |
| Old `profile.hometown` | Included “Family home.” Removed along with the raw location projection in this task. |
| `experiences[irvl-robotics-research].overview` | Starts “Affiliation status, read this before writing any bullet.” This is a writing instruction, followed by private-reference third-person affiliation/coordination prose. The substantive caveat that this is not a formal lab appointment must survive any public rewrite. |
| `experiences[community-involvement].overview` | Third-person “he”/“his mother” prose and family context, rather than an authored public role description. |
| `projects[sai-meghna-dance-school].overview` | Includes “run by Karthik's mother.” Family context should be a deliberate public choice, not incidental extraction. |
| `projects[signlang-ai].overview` | “Built ... by Karthik and one collaborator.” Third-person note voice, although the collaboration fact itself is legitimate. |
| `projects[agentflow].overview` | “It remains listed on the live portfolio site.” Internal/old-site inventory bookkeeping in a project description. |
| `direction.summary` | Repeated “Karthik's,” “he,” and “his” private-reference voice, plus accomplishment/semester material not appropriate to copying wholesale into Current. The homepage uses `core` and the verbatim learning statuses instead. |
| `projects[*].resume_ready` and `experiences[*].resume_ready` | Boolean rather than prose, but still internal resume bookkeeping in the public contract. Left unchanged because removing project/experience schema fields was not authorized by this profile fix. |

The recurring structural risk is the extractor's `firstParagraph(..., 'Overview'/'Role')`: it treats the first reference paragraph as display-ready prose. The IRVL case proves that even an explicit frontmatter allowlist does not protect against instructions or coordination details embedded in that paragraph. Explicit public overview fields would address the same class of problem before record pages consume these values.

## Mockup, documents, and decisions

- Followed addendum section 6: Hero, Statement, Selected Work, Current. No Research band.
- Preserved the already-built Base shell rather than writing page-specific header/footer markup. Its stacked right-side metadata, nav/exposure, and Band-owned rhythm differ from the older compact mockup header. This follow-up changes its data, not its approved composition.
- Used the primitive Container measure and type tokens, not the mockup's fixed 64px inset, 152px display size, or 18px serif override. These are documented authority differences; pixel identity is not claimed.
- Used the approved editorial statements from `site.json`, not the mockup's superseded factual paragraphs.
- Selected projects from `index_order`, preserving JSON taglines, status/award wording and primary stacks rather than retyping mockup descriptions.
- Current retains exactly “Reading stage. No kernels written yet.” It contains no metric, award, or project row.
- Used the tokenized 24px paragraph gap through existing Container composition. No new grouping primitive was added.
- All newly authored homepage copy is in `site.json`; portfolio strings come from generated JSON. Numeric enumerators/count/year and separators are formatting of that data. No placeholder or hardcoded prose in the page.
- HeroTitle is the only new primitive and was explicitly approved. The mobile token floor conflict was resolved by the explicit 52px minimum approval; no other typography token changed.

The mobile typography blocker is resolved and the full verification suite passes with the stricter test intact.
