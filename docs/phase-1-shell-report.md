# Shared shell and content-boundary handoff

Implemented the approved plan. No new client JavaScript or dependency was added. The real production build still has one scaffold page; representative routes exist only in the isolated shell test build.

## Verification

- `pnpm verify`: exit 0.
- 154 unit tests across 20 files passed.
- 33 production theme/no-flash browser tests passed.
- 18 shell browser tests passed, including axe in both registers at 375, 768, and 1440.
- Post-build serif gate passed. Its two negative fixtures also remain permanent regression tests.
- `pnpm shots`: 30 styleguide capture, accessibility, and interaction checks passed.
- `git diff --check`: clean.
- Extractor: **18 curated / 0 fallback**, five selected projects in the supplied order, eleven featured projects.
- A fixture removes Pondr's primary stack: output is React 18, Vite, React Flow, Zustand, while the full stack retains 23 entries. A five-item curated fixture emits its first four entries.
- The extraction integration test copies site.json into its temporary content directory and compares its bytes after each extraction. It remains identical.

## Shell screenshots

The six files below show the throwaway Work route, including one shared header, one main landmark, one shared footer, and two serif uses. They are isolated test output, not Phase 2 pages.

| Width | Paper | Plate |
| --- | --- | --- |
| 375 | [mobile-paper.png](reference/shell/mobile-paper.png) | [mobile-plate.png](reference/shell/mobile-plate.png) |
| 768 | [tablet-paper.png](reference/shell/tablet-paper.png) | [tablet-plate.png](reference/shell/tablet-plate.png) |
| 1440 | [desktop-paper.png](reference/shell/desktop-paper.png) | [desktop-plate.png](reference/shell/desktop-plate.png) |

The corresponding six existing images in `docs/reference/styleguide/` were refreshed as well: mobile-paper.png, mobile-plate.png, tablet-paper.png, tablet-plate.png, desktop-paper.png, and desktop-plate.png.

## Client JavaScript

| Output | Gzip |
| --- | --- |
| Production /index.html | 0.67 KB |
| Every isolated shell fixture page | 0.67 KB (same script bodies) |
| Production site total, unique code | 0.67 KB |
| Added by the shell | 0.00 KB |

There are no external script assets. Both inline bodies match their pre-shell SHA-256 hashes byte for byte:

- Bootstrap, 417 bytes: `45364dfa5e1b20d4b0c48695b2e4d8c5d90596a5d076115e44a23d29c0dbda74`.
- Exposure handler, 1067 bytes: `6169d7776ffc509f283875a8880cdf41b42330fe383fd2162dfe51782b4d88c2`.

The site budget previously omitted inline scripts. Its corrected total is 0.67 KB, not 0.00 KB. This is an accounting correction, not added browser code.

## Diff by file

This inventory covers the working diff for the data fix and shell, including changes retained from the preceding data-fix turn.

| File | Change |
| --- | --- |
| `.env.local (ignored)` | Sets the supplied VAULT_PATH; preserves existing environment entries. |
| `scripts/sync-vault.ts` | Loads .env.local with Node's loadEnvFile; existing process variables retain precedence. |
| `scripts/schema.ts` | Adds primary stacks, selection order, relocation, and input-only IRVL coordination fields. |
| `scripts/extract-vault.ts` | Emits curated stack/selection/relocation fields and reports curated versus fallback counts. |
| `content/projects.json` | Regenerated all 18 curated stacks, five ordered selections, and corrected published metric values; preserves full stacks and eleven featured flags. |
| `content/experiences.json` | Regenerated corrected metrics and the newly synced ninth experience, IRVL; private coordination fields remain excluded. |
| `content/profile.json` | Adds the authored relocation status. |
| `content/counts.json` | Reflects nine experiences from the synced vault. |
| `content/site.json` | New hand-authored site copy with the approved editorial statements, edition metadata, and colophon copy. |
| `src/lib/site.ts` | Strict site-content schema and guards against portfolio names, dates, role/award claims, and numeric or spelled-out quantitative claims. |
| `src/lib/navigation.ts` | Shared destinations and trailing-slash/nested-Work current-route matching. |
| `src/components/primitives/EditorialSerif.astro` | Plain-text Georgia italic role, p/span only, no arbitrary slot; emits the audit marker. |
| `src/components/primitives/MetaGroup.astro` | Required label and metadata lines; dl/dt/dd composition using Meta and Control, token gap, no general-purpose slot. |
| `src/components/primitives/Control.astro` | Current-page square/aria-current support; external links always select the arrow glyph. |
| `src/components/primitives/Container.astro` | Responsive nested placement and nav labeling; neutralizes Tailwind's conflicting container max-width. |
| `src/components/primitives/IndexRow.astro` | Renders only stack_primary, with a defensive four-item cap. |
| `src/components/primitives/Rule.astro` | Allows rule overflow and anchors the registration line exactly 3px below the primary line. |
| `src/components/SiteHeader.astro` | Composes the shared name, three metadata clusters, navigation, exposure control, and signature rule. |
| `src/components/SiteFooter.astro` | Composes three metadata columns, token-derived palettes, registered rule, empty instrument slot, and italic line. |
| `src/layouts/Base.astro` | Owns the single header, main landmark, and footer; bootstrap unchanged. |
| `src/pages/index.astro` | Removes page-owned shell; keeps a minimal primitive-composed scaffold. |
| `src/pages-dev/styleguide.astro` | Uses the shared shell, specimens the new primitives, consumes curated stacks, and corrects the no-status specimen label mismatch. |
| `src/pages-dev/shell.astro` | Throwaway primitive-composed page for isolated shell-route verification. |
| `astro.shell.config.mjs` | Test-only route injection and isolated .astro/shell-dist output without the deployment adapter. |
| `playwright.shell.config.ts` | Three-width Chromium matrix served on port 4322. |
| `scripts/check-serif.ts` | Post-build DOM audit of every emitted HTML page; rejects a third serif use or forbidden placement. |
| `scripts/budget.ts` | Includes unique inline script bodies in the site total, fixing the misleading zero total. |
| `package.json` | Adds shell build/test and serif commands; verify extracts first and builds before output-dependent tests. |
| `tests/content-em-dash.test.ts` | Recursively audits all top-level content JSON strings; reports file, JSON path, and record slug. |
| `tests/site-content.test.ts` | Site-copy schema/negative cases, current-route cases, and acceptance of input-only coordination fields. |
| `tests/project-index-content.test.ts` | Curated cap/order, fallback integration fixture, full-stack preservation, private-field exclusion, and byte-identical site.json across extraction. |
| `tests/budget-inline.test.ts` | Proves shared inline code counts once in the unique-site budget. |
| `tests/serif-gate.test.ts` | Permanently runs the two deliberately invalid HTML fixtures and requires rejection. |
| `tests/fixtures/three-serif.html` | Three-instance negative fixture. |
| `tests/fixtures/forbidden-serif.html` | Heading and navigation/button negative fixture. |
| `tests/e2e-shell/shell.spec.ts` | Shell screenshots/axe, geometry, registration offset, nav semantics, arrows, hit areas, focus, palette derivation, production isolation, and exact script hashes. |
| `tests/e2e-styleguide/styleguide.spec.ts` | Adds rendered primary-stack and plain-specimen assertions. |
| `tests/styleguide-excluded.test.ts` | Documents the corrected build-before-test order. |
| `CLAUDE.md` | Documents the authored-copy exception, shell ownership, new primitives, content gate, and verification workflow. |
| `docs/phase-1-shell-report.md` | This evidence and handoff report. |

The six new shell screenshots and six refreshed styleguide screenshots are enumerated above. Local vault edits are listed below; those source notes remain ignored and are not committed.

## Em-dash gate: captured failure, verbatim

Command: `pnpm exec vitest run tests/content-em-dash.test.ts --reporter=verbose`.

The first scan found 37 fields in the then-current JSON: 28 project metric values and nine experience metric values. The paths below refer to that initial output; use the included slugs and the source-cell list below when mirroring changes.

```text

 RUN  v4.1.11 C:/Users/coolk/Downloads/portfolio-v2/portfolio-v2

 × tests/content-em-dash.test.ts > rejects an em dash in any published content string 13ms
   → Em dash in 37 published field(s):
content/experiences.json.experiences[2].metrics[2].value (community-involvement)
content/experiences.json.experiences[3].metrics[3].value (emergence-ai)
content/experiences.json.experiences[3].metrics[4].value (emergence-ai)
content/experiences.json.experiences[4].metrics[1].value (ganglia-guardian-lab-ml-research)
content/experiences.json.experiences[4].metrics[2].value (ganglia-guardian-lab-ml-research)
content/experiences.json.experiences[4].metrics[3].value (ganglia-guardian-lab-ml-research)
content/experiences.json.experiences[6].metrics[7].value (sukha-foundation)
content/experiences.json.experiences[7].metrics[2].value (ut-design-research-lab)
content/experiences.json.experiences[7].metrics[3].value (ut-design-research-lab)
content/projects.json.projects[0].metrics[2].value (agentflow)
content/projects.json.projects[1].metrics[3].value (arkos)
content/projects.json.projects[1].metrics[4].value (arkos)
content/projects.json.projects[1].metrics[5].value (arkos)
content/projects.json.projects[2].metrics[4].value (autopm)
content/projects.json.projects[3].metrics[6].value (celestai)
content/projects.json.projects[3].metrics[7].value (celestai)
content/projects.json.projects[5].metrics[6].value (devcopilot)
content/projects.json.projects[5].metrics[7].value (devcopilot)
content/projects.json.projects[7].metrics[4].value (edutube)
content/projects.json.projects[9].metrics[3].value (matcha)
content/projects.json.projects[9].metrics[4].value (matcha)
content/projects.json.projects[10].metrics[4].value (newt)
content/projects.json.projects[10].metrics[6].value (newt)
content/projects.json.projects[11].metrics[4].value (pocket-secretary)
content/projects.json.projects[11].metrics[5].value (pocket-secretary)
content/projects.json.projects[11].metrics[6].value (pocket-secretary)
content/projects.json.projects[12].metrics[5].value (pondr)
content/projects.json.projects[13].metrics[5].value (portfolio-site)
content/projects.json.projects[13].metrics[6].value (portfolio-site)
content/projects.json.projects[14].metrics[5].value (sai-meghna-dance-school)
content/projects.json.projects[14].metrics[6].value (sai-meghna-dance-school)
content/projects.json.projects[15].metrics[3].value (signlang-ai)
content/projects.json.projects[15].metrics[4].value (signlang-ai)
content/projects.json.projects[15].metrics[5].value (signlang-ai)
content/projects.json.projects[15].metrics[6].value (signlang-ai)
content/projects.json.projects[15].metrics[7].value (signlang-ai)
content/projects.json.projects[16].metrics[8].value (typeshi)
 ✓ tests/content-em-dash.test.ts > finds literal and JSON-escaped em dashes in nested strings 2ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  tests/content-em-dash.test.ts > rejects an em dash in any published content string
Error: Em dash in 37 published field(s):
content/experiences.json.experiences[2].metrics[2].value (community-involvement)
content/experiences.json.experiences[3].metrics[3].value (emergence-ai)
content/experiences.json.experiences[3].metrics[4].value (emergence-ai)
content/experiences.json.experiences[4].metrics[1].value (ganglia-guardian-lab-ml-research)
content/experiences.json.experiences[4].metrics[2].value (ganglia-guardian-lab-ml-research)
content/experiences.json.experiences[4].metrics[3].value (ganglia-guardian-lab-ml-research)
content/experiences.json.experiences[6].metrics[7].value (sukha-foundation)
content/experiences.json.experiences[7].metrics[2].value (ut-design-research-lab)
content/experiences.json.experiences[7].metrics[3].value (ut-design-research-lab)
content/projects.json.projects[0].metrics[2].value (agentflow)
content/projects.json.projects[1].metrics[3].value (arkos)
content/projects.json.projects[1].metrics[4].value (arkos)
content/projects.json.projects[1].metrics[5].value (arkos)
content/projects.json.projects[2].metrics[4].value (autopm)
content/projects.json.projects[3].metrics[6].value (celestai)
content/projects.json.projects[3].metrics[7].value (celestai)
content/projects.json.projects[5].metrics[6].value (devcopilot)
content/projects.json.projects[5].metrics[7].value (devcopilot)
content/projects.json.projects[7].metrics[4].value (edutube)
content/projects.json.projects[9].metrics[3].value (matcha)
content/projects.json.projects[9].metrics[4].value (matcha)
content/projects.json.projects[10].metrics[4].value (newt)
content/projects.json.projects[10].metrics[6].value (newt)
content/projects.json.projects[11].metrics[4].value (pocket-secretary)
content/projects.json.projects[11].metrics[5].value (pocket-secretary)
content/projects.json.projects[11].metrics[6].value (pocket-secretary)
content/projects.json.projects[12].metrics[5].value (pondr)
content/projects.json.projects[13].metrics[5].value (portfolio-site)
content/projects.json.projects[13].metrics[6].value (portfolio-site)
content/projects.json.projects[14].metrics[5].value (sai-meghna-dance-school)
content/projects.json.projects[14].metrics[6].value (sai-meghna-dance-school)
content/projects.json.projects[15].metrics[3].value (signlang-ai)
content/projects.json.projects[15].metrics[4].value (signlang-ai)
content/projects.json.projects[15].metrics[5].value (signlang-ai)
content/projects.json.projects[15].metrics[6].value (signlang-ai)
content/projects.json.projects[15].metrics[7].value (signlang-ai)
content/projects.json.projects[16].metrics[8].value (typeshi)
 ❯ tests/content-em-dash.test.ts:22:34
     20|     emDashFields(JSON.parse(readFileSync(join('content', file), 'utf8'…
     21|   );
     22|   if (failures.length > 0) throw new Error(`Em dash in ${failures.leng…
       |                                  ^
     23| });
     24|

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed (1)
      Tests  1 failed | 1 passed (2)
   Start at  22:45:35
   Duration  346ms (transform 36ms, setup 0ms, import 74ms, tests 16ms, environment 0ms)
```

## Source corrections to mirror

All manual replacements below change a standalone missing-value placeholder to `Not recorded`, preserving the existing metric tag. There are **34 cells in 19 local notes**. No other body punctuation was cleaned.

Paths are relative to `content/vault/`, and correspond to the same paths inside the Obsidian source.

| Source note | Metric value cells changed |
| --- | --- |
| `projects/AgentFlow.md` | Independently deployed |
| `projects/Arkos.md` | Forecast accuracy (MAE / RMSE / MAPE); Training dataset for the LSTM; Demonstrated cost savings |
| `projects/AutoPM.md` | Latency, cost, or token figures |
| `projects/CelestAI.md` | Detector used to measure Recall/F1/ROC-AUC; Training compute and time per model |
| `projects/DevCopilot.md` | Measured p50 / p95 latency; Users besides the author |
| `projects/EduTube.md` | Search quality, indexing time, video length limits |
| `projects/Matcha.md` | Match quality evaluation; Participants scraped / matches made |
| `projects/NEWT.md` | News sources or ingestion API; Summaries generated, sources ingested |
| `projects/Pocket Secretary.md` | Parsing accuracy on ambiguous inputs; Published to an app store; Users |
| `projects/Pondr.md` | Real-user validation |
| `projects/Portfolio Site.md` | Lighthouse / performance scores; Traffic |
| `projects/Sai Meghna Dance School.md` | Lighthouse scores; Traffic, contact submissions, chatbot usage |
| `projects/SignLang AI.md` | Frame rate / inference latency; Placement |
| `projects/TypeShi.md` | Users / tests taken |
| `experiences/Community Involvement.md` | Dates |
| `experiences/Emergence AI.md` | Measured accuracy figures; Number of evals run / prompts designed |
| `experiences/Ganglia Guardian Lab - ML Research.md` | Model accuracy achieved; Videos / sessions processed; GPU hardware |
| `experiences/Sukha Foundation.md` | Currently operating |
| `experiences/UT-Design Research Lab.md` | Digitization method (manual, scripted, or CV-assisted); ANN training results |

The other three originally flagged values were already resolved in the synced SignLang AI note and were preserved:
- Model architecture: “None built; Google Teachable Machine”.
- Training dataset: “None; self-photographed hand images”.
- Classification accuracy: “Never measured”.

These were upstream changes, not invented replacements.

## Extract and green gate, verbatim

```text

> karthikyammanur-me@0.0.0 extract C:\Users\coolk\Downloads\portfolio-v2\portfolio-v2
> node scripts/extract-vault.ts


Vault extract
---------------------------------------------
  projects:     18
  index stacks: 18 curated / 0 fallback
  experiences:  9
  hackathons:   6  (derived from context: hackathon)
  awards:       3
  images:       184  (from content/gallery.json)
  direction:    3 learning topic(s)
---------------------------------------------
  wrote 4 file(s): projects.json, experiences.json, profile.json, counts.json


 RUN  v4.1.11 C:/Users/coolk/Downloads/portfolio-v2/portfolio-v2

 ✓ tests/content-em-dash.test.ts > rejects an em dash in any published content string 4ms
 ✓ tests/content-em-dash.test.ts > finds literal and JSON-escaped em dashes in nested strings 1ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  22:48:27
   Duration  244ms (transform 24ms, setup 0ms, import 42ms, tests 6ms, environment 0ms)
```

The synced vault also introduced IRVL as a ninth experience. Its `team`, `manager`, and `can_vouch` fields are accepted only as private input bookkeeping; the explicit output allowlist still excludes all three, and the integration test asserts that exclusion.

## Serif gate: deliberate failure, verbatim

Command: `node scripts/check-serif.ts tests/fixtures/three-serif.html`.

```text
Using Node v24.20.0
FAIL tests\fixtures\three-serif.html: 3 EditorialSerif uses; maximum is 2.
```

The normal gate runs after the production build, and counts all rendered HTML pages. A separate negative fixture proves heading and navigation/button placement is rejected. The shell contributes one serif line; the test fixture supplies the second, without building unfinished heroes.

## Decisions and additional fixes

- Implemented the approved factual boundary. The original factual statement paragraphs were replaced with the two editorial paragraphs in the approved plan. Edition dates and the supplied grid specification are explicit site-metadata exceptions.
- The footer prints both labeled palettes from tokens.ts at build time. Neither register needs client code or different markup to report its colors.
- Screenshot review exposed Tailwind's .container max-width collision. The primitive now produces the specified 1408px grid at a 1440px viewport.
- The browser's default hr clipping hid the registration/signature artifacts. Rule now permits overflow and the footer accent line is anchored exactly 3px below the primary rule.
- Verification builds before output-dependent tests, so a cold CI checkout does not inspect missing or stale dist files.
- VAULT_PATH is configured locally and sync:vault now loads .env.local natively. No sync was run over the newly edited local vault.
- No deviation from the approved plan. No deployment, new framework, new production route, or Phase 3 instrument output was added.
