# Hackathons implementation report

`/hackathons` is an event index with six numbered entries, newest first. Each
entry has the event name, source month, sourced placement or no placement line,
recorded team size where available, and a named link to its existing project
record with the project's existing tagline.

The placement criterion in the initial brief conflicts with the current source.
`content/hackathons.json` and the local vault contain two placements: Pondr and
AutoPM. The third award on `/work` belongs to CelestAI, whose context is research.
Pondr and AutoPM also have no recorded team size. The page therefore has two
accented placements, four recorded team sizes, and no invented participation,
placement, or missing-data statuses. No generated content was changed.

The order is HackAI 2026, Hacks for Hackers 2026, HackUTD 2025, HackRice 2025,
HackAI 2025, HackUTD 2024. January 2026 precedes November 2025, following the
requested reverse chronology.

## Diff by file

| File | Change |
| --- | --- |
| `src/pages/hackathons.astro` | Static event index. Membership, ordering, dates, awards and team sizes come from hackathons JSON. Project JSON supplies the existing tagline and validates the destination. |
| `content/site.json` | Page title, event-count label, and short explanation of the shared project records. |
| `src/lib/site.ts` | Strict validation for those three editorial strings. The portfolio schema in `scripts/schema.ts` is unchanged. |
| `tests/hackathons-content.test.ts` | Asserts the complete hackathon projection, source facts, exclusion of the research award, and strict editorial copy. |
| `tests/e2e/hackathons.spec.ts` | Six viewport/register checks for chronology, numbering, actual accent colors, omitted statuses and missing team sizes, JSON-sourced copy, working keyboard navigation to every record, focus visibility, hit areas, overflow, axe, zero CLS, screenshots and equality with the existing shell scripts. |
| `tests/e2e/content-copy.ts` | Registers event-count and team-size formatting as explicit derivations of JSON values. |
| `package.json` | Includes the hackathons matrix in `pnpm shots`. |
| `lighthouserc.json` | Adds `/hackathons/` to the existing mobile audit URLs without changing thresholds. |
| `astro.shell.config.mjs` | Stops injecting the obsolete hackathon placeholder into the isolated test build now that the production route exists. No deployment config changed. |
| `tests/e2e-shell/shell.spec.ts` | Moves fixture-only geometry checks to the existing `/unlisted` fixture and asserts its identity. Keeps all geometry, serif, axe, routing and script assertions, including the real hackathons page. |
| `docs/reference/shell/*.png` | Refreshes six shell screenshots on the dedicated fixture. |
| `docs/reference/hackathons/*.png` | Six full-page screenshots. |
| `docs/reference/hackathons/measurements.json` | Both Lighthouse audit sets, unchanged thresholds, and final client-script byte/hash evidence. |
| `docs/phase-2-hackathons-report.md` | This report. |

## Screenshots

| Width | Paper | Plate |
| --- | --- | --- |
| 375 | [Paper](reference/hackathons/mobile-paper.png) | [Plate](reference/hackathons/mobile-plate.png) |
| 768 | [Paper](reference/hackathons/tablet-paper.png) | [Plate](reference/hackathons/tablet-plate.png) |
| 1440 | [Paper](reference/hackathons/desktop-paper.png) | [Plate](reference/hackathons/desktop-plate.png) |

All six were visually inspected. Event headings remain dominant, result metadata
stays aligned, links remain neutral at rest, and mobile retains an empty fourth
column beside the content. The page uses the existing header, footer, rules and
Band spacing in both registers.

## Primitive fit and editorial judgment

`IndexRow` fought the content model: it binds the main link to the title and its
details cell to `stack_primary`. An event heading should identify the event;
the link should name the project it opens. Putting team size into a stack prop
would also misrepresent the primitive's contract. It was left unchanged.

The page instead composes Band, Container, RowTitle, Body, Meta, Control,
SectionTitle and Rule. No new primitive, client script, dependency or token was
added. The responsive event/result/project column arrangement is an uncovered
layout decision, resolved with the existing grid and spacing tokens: on desktop,
event columns 2-5, results 6-8, project 9-11, date 12. Tablet and mobile retain the
same content and asymmetric grid.

This earns a modest place beside `/work` as an event-and-results reference.
It makes the event chronology and placements much easier to scan than finding
them among the full project inventory. It adds little new narrative, and it
would be thin as a standalone showcase. Its value is the alternate organization;
adding repeated project details would diminish it.

The substantive disagreement is with the claimed placement count:
the source supports two. Missing team sizes are a source limitation, so those
fields are omitted. The choice to compose existing primitives follows the
brief's allowance to decline IndexRow when its shape fights the content.

## Validation

`pnpm verify` exited 0 on Node 24.20.0, using the existing `SHELL_PORT=4342`
override because other local servers occupied the default shell port. It passed
lint, type checking, extraction/build, 291 unit tests, 142 browser tests, all 18
shell tests, typography/content gates, and the JavaScript budget. The two existing
browser skips are the tablet/desktop variants of an archive check intentionally
run only on mobile; no test or axe rule was suppressed for this change.

The hackathons checks pass at 375, 768 and 1440 in both Paper and Plate: zero axe
violations, exact zero observed CLS, and successful keyboard navigation through
all six project destinations. No overflow or undersized project-link hit areas.

The budget gate measures `/hackathons` at **0.67 KB gzipped**, matching `/work`.
Unique client JavaScript across the site remains **1.92 KB**. SHA-256 comparisons
of the inline script bodies in all 30 pre-existing production pages found no
changes. The new page uses the same two script bodies as the previous `/work`.

`pnpm shots` exited 0: 109 production checks passed, followed by 31 styleguide
checks. Each suite retains two existing archive checks scoped to mobile. The six
hackathon captures and their axe/CLS assertions all passed.

Artifact review found photo placeholders in the unrelated tablet styleguide
captures despite the passing harness. A focused recapture recovered Plate;
Paper still showed placeholders, so its previous valid reference was retained.
The six new `/hackathons` screenshots contain no images and were unaffected.

The focused Lighthouse command was
`pnpm lh --collect.url=http://localhost:4323/hackathons/`. It uses the committed
mobile settings and all existing pessimistic assertions. Its final three-run set
exited 0:

| Run | Performance | Accessibility | LCP (ms) | CLS | TBT (ms) |
| --- | --- | --- | --- | --- | --- |
| 1 | 100 | 100 | 1061.292 | 0.000 | 0 |
| 2 | 100 | 100 | 1055.968 | 0.000 | 0 |
| 3 | 100 | 100 | 1054.728 | 0.000 | 0 |

The initial audit set scored 98/100/100 performance and 100 accessibility with
zero CLS throughout, but its first run measured 166.279 ms TBT and failed the
50 ms gate. Lighthouse classified its long tasks as unattributable; the cause
was not established. The two other initial runs measured zero TBT. The complete
three-run audit was repeated without changing the page, scripts or assertions.
Both sets, including the failure, are retained in
[measurements.json](reference/hackathons/measurements.json). This is observed
run-to-run variability, not a claim that the first result did not happen.

The source-data limitation remains: this implementation cannot truthfully meet
the brief's original accented-placement criterion or show the two absent team
sizes until the source facts are corrected.
