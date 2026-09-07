# Photo archive delivery

Implemented in the `archive` worktree (`pv2-archive`). No deployment or DNS changes were made.

## Acceptance results

The final `pnpm verify`, `pnpm shots`, and `pnpm lh` all exited **0**.

- Verify: 190 unit tests passed (6 skipped), 61 browser tests passed (2 intentionally skipped duplicate CLS runs), and 18 shell tests passed.
- Shots: 28 production tests and 31 styleguide/stress tests passed; captures cover 375, 768, and 1440 pixels in Paper and Plate.
- The complete 184-record stress fixture loaded and decoded every image at **CLS 0.000**. The fixture is absent from `dist/`.
- Production `/archive` (8 images) and Dallas (57 images) both remained **CLS 0.000** after scrolling through and decoding every lazy image.
- The native dialog passed arrows, circular source-order navigation, Escape, native modality, focus return, caption-edge alignment, and axe checks at all three widths in both registers.
- Every resting archive image uses the register grayscale filter. Hover and keyboard focus affect only the selected tile, with unchanged geometry, border, and shadow. The lightbox uses the photograph's unfiltered colour.
- The homepage image plate continues to use grayscale, including on interaction.

## Lighthouse and first-view transfer

Lighthouse 12.6.1, Chromium 151.0.7922.34, mobile 375 × 812, DPR 1, simulated throttling (150ms RTT, 1638.4 Kbps, CPU ×4). All **nine** cold-navigation runs scored **100 performance / 100 accessibility**, **CLS 0.000**, and **TBT 0ms**.

The assertions use the pessimistic aggregation: the worst of the three runs must pass. Failed HTTP image requests also fail the command, preventing a blocked photograph from producing a misleading score.

| Page | LCP runs, ms | Worst LCP | Largest first-view transfer |
| --- | --- | --- | --- |
| `/` | 1134.796 / 1133.4965 / 1134.06665 | 1.135s | 51,310 bytes / 50.11 KB |
| `/archive` | 1059.646 / 1059.1605 / 1057.342 | 1.060s | 222,151 bytes / **216.94 KB** |
| `/archive/dallas` | 1133.35425 / 1132.87585 / 1133.68235 | 1.134s | 168,357 bytes / **164.41 KB** |

KB means 1,024 bytes. First-view weight comes directly from Lighthouse's `total-byte-weight`, including the document, font, image bytes, styles, and native lazy loads triggered during the initial cold navigation. It is not a full-scroll estimate. There were zero failed image requests in every final run.

[All unrounded measurements and run timestamps](reference/archive/measurements.json). Full Lighthouse HTML/JSON reports remain in `.lighthouseci/reports/`.

## How 184 photographs are handled

`/archive` is an eight-location photographic contact sheet. Each representative is the first committed image for its location. Links lead to the complete location with persistent location navigation; there is no pagination or client-side filtering.

| Location | Images |
| --- | ---: |
| Dallas | 57 |
| Houston | 42 |
| Vegas | 34 |
| Boston | 24 |
| San Antonio | 11 |
| Austin | 6 |
| San Diego | 6 |
| Galveston | 4 |
| Total | 184 |

The real dataset contains 147 portraits, 37 landscapes, and 117,128 bytes of embedded blur-placeholder strings. Rendering all 184 at once would front-load that markup and expose roughly 10 MB of estimated full-scroll imagery. The largest location is 57/184 of the collection, so the same estimate becomes roughly 3.1 MB for Dallas. Those full-scroll figures remain estimates, not the measured first-view weights above.

Each location stays a continuous contact sheet, and its lightbox wraps through the committed source order. The 4/8/12-track grid uses build-time aspect-ratio spans and dense placement. Photographs retain their own aspect ratios; no cropping or client measurement loop is involved.

## Client JavaScript

| Payload | Gzipped |
| --- | ---: |
| Archive index, including existing theme code | 0.67 KB |
| Location page, including existing theme code and lightbox | 1.12 KB |
| Isolated lightbox payload | **0.55 KB / 2 KB limit** |
| Current built-site total | **1.12 KB / 40 KB limit** |

Only the lightbox adds client code. It is vanilla TypeScript, uses `showModal()`, leaves Escape and focus containment to the native element, and restores the opener on close.

## Screenshots

All six contact-sheet captures were visually inspected after image decoding, with the pointer parked outside the tiles. These are main-content captures; the existing warm Paper/Plate interface stocks remain as specified.

| Width | Paper | Plate |
| --- | --- | --- |
| 375 | [Archive](reference/archive/mobile-paper.png) | [Archive](reference/archive/mobile-plate.png) |
| 768 | [Archive](reference/archive/tablet-paper.png) | [Archive](reference/archive/tablet-plate.png) |
| 1440 | [Archive](reference/archive/desktop-paper.png) | [Archive](reference/archive/desktop-plate.png) |

| Width | Paper lightbox | Plate lightbox |
| --- | --- | --- |
| 375 | [Lightbox](reference/archive/lightbox-mobile-paper.png) | [Lightbox](reference/archive/lightbox-mobile-plate.png) |
| 768 | [Lightbox](reference/archive/lightbox-tablet-paper.png) | [Lightbox](reference/archive/lightbox-tablet-plate.png) |
| 1440 | [Lightbox](reference/archive/lightbox-desktop-paper.png) | [Lightbox](reference/archive/lightbox-desktop-plate.png) |

## Diff by file

| File | Change |
| --- | --- |
| `src/pages/archive/index.astro` | Eight-location contact sheet composed from the existing shell, Band, Container, SectionTitle, and Meta. |
| `src/pages/archive/[location].astro` | Eight static complete-location views with shared location navigation and one native dialog. |
| `src/components/ArchiveGrid.astro` | Dense responsive 4/8/12-track grid; only the first entry is eager/high-priority. |
| `src/components/ArchiveTile.astro` | Image, Control, and Meta composition, intrinsic dimensions, blur placeholder, calculated spans, and isolated grayscale transition. |
| `src/components/ArchiveLocationNav.astro` | JSON-labelled navigation with the current location marked semantically. |
| `src/components/ArchiveLightbox.astro` | Native modal, circular arrows/buttons, Escape, opener focus restoration, unfiltered colour, and Meta captions aligned to the image. |
| `src/lib/gallery.ts` | Grouping, count ordering, display labels, date fallback, captions, and deterministic aspect spans. |
| `src/lib/image.ts` | Portrait and landscape archive sizing presets. |
| `src/components/Image.astro` | Optional embedded 400px AVIF candidate while preserving all larger responsive candidates and WebP fallback. |
| `src/lib/archive-preview.ts` | The existing first Dallas record's 400px Cloudinary AVIF derivative, embedded only in its priority tile. |
| `src/layouts/Base.astro` | Archive-specific delivery of the existing Archivo face's critical subset; regular pages retain the original font delivery. |
| `public/fonts/archivo-archive.woff2` | 14,700-byte ASCII/arrow, 400–700 variable subset of the committed Archivo font. |
| `scripts/subset-font.py` | Reproducible `--archive` mode using the committed font, with no network fetch. |
| `src/components/primitives/Body.astro` | Removes duplicate inherited body typography declarations to keep the homepage's route CSS below Astro's automatic inline threshold. |
| `src/components/primitives/HeroTitle.astro` | Removes a redundant minimum-width declaration, with overflow and screenshots rechecked. |
| `src/components/primitives/IndexRow.astro` | Combines identical row-placement selectors, reducing CSS without changing placement. |
| `src/styles/tokens.css` | Adds only the approved register-aware `--archive-image-color-filter`, preserving brightness and contrast. |
| `content/site.json` | Archive labels, count/caption templates, unknown-date copy, and dialog controls. |
| `src/lib/site.ts` | Strict archive-copy schema and exact template-placeholder validation. |
| `src/lib/navigation.ts` | Archive remains current for descendant routes. |
| `astro.config.mjs` | Approved `/classified` → `/archive` 301; dev-only stress fixture injection. |
| `astro.shell.config.mjs` | Keeps production redirects out of isolated shell fixtures. |
| `src/pages-dev/archive-stress.astro` | Non-shipping fixture composed from the same grid and all 184 real records. |
| `tests/gallery-archive.test.ts` | Complete unique coverage, expected location counts/order, stable spans, and caption/date behavior. |
| `tests/archive-redirect.test.ts` | Verifies the generated Vercel 301 configuration. |
| `tests/site-content.test.ts` | Strict archive-copy and placeholder validation cases. |
| `tests/e2e/content-copy.ts` | Recognizes only JSON-derived archive captions, labels, and counts. |
| `tests/e2e/archive.spec.ts` | Responsive and register checks, geometry/colour isolation, axe, dimensions, native dialog behavior, screenshots, and production CLS. |
| `tests/e2e-styleguide/archive-stress.spec.ts` | Scrolls through and decodes all 184 photographs, requiring exact zero CLS. |
| `tests/e2e-shell/shell.spec.ts` | Covers Archive descendant matching and scopes shell fixtures correctly after real archive routes exist. |
| `package.json` | Includes the archive in `pnpm shots`. No dependencies changed. |
| `scripts/budget.ts` | Isolates and gates lightbox gzip bytes while retaining page/site gates. |
| `lighthouserc.json` | Three runs each for homepage, archive index, and Dallas; zero CLS and worst-run assertions. |
| `scripts/lighthouse.ts` | Supports targeted diagnostics, rejects failed image transfers, and records each run's exact metrics. |
| `docs/reference/archive/*-paper.png`, `*-plate.png` | Twelve archive/lightbox screenshots listed above. |
| `docs/reference/styleguide/desktop-paper.png` | Regenerated by the required screenshot command. |
| `docs/reference/styleguide/tablet-plate.png` | Regenerated by the required screenshot command. |
| `docs/reference/archive/measurements.json` | Portable final measurements, environment, command outcomes, and CLS/JS evidence. |
| `docs/archive-report.md` | This file-by-file handoff report. |

## Interpretations and disagreements

No disagreement with the requested behaviour. The approved interpretation remains eight complete location views, with the non-shipping 184-image fixture proving the zero-CLS requirement.

Meeting the LCP ceiling required two delivery optimizations beyond the initial component outline: embedding the existing first image's smallest AVIF candidate, and embedding a reproducible subset of the existing Archivo outlines on archive routes. Higher-resolution image candidates remain responsive, and the existing font-generation script owns the subset. Neither optimization changes the photographic record, typography design, content facts, or client-script count.

No new primitive, dependency, masonry library, scripted focus trap, fifth client script, public service API, deployment, or DNS change was introduced.
