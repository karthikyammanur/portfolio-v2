# Local project and experience images

Implementation and browser evidence, September 16, 2026. Based on main at
`09f36ea0bee502fdcaa2bdf3d2e1b09dbe1ee607`.

Twenty selected source images now render: fourteen project plates and six experience images.
Astro generates AVIF and WebP variants, responsive source sets, and intrinsic dimensions.
File presence controls rendering. There is no authored image-path registry or vault image field.
The editorial descriptions in `site.json` supply captions and accessible names only.

## Diff by file

| File | Change |
| --- | --- |
| `src/assets/projects/*` | Fourteen renamed source images; inventory below. |
| `src/assets/experiences/*` | Six renamed source images; inventory below. |
| `src/lib/local-images.ts` | Build-time asset discovery by generated slug; absent files return no image, duplicate stems fail loudly. |
| `src/components/Image.astro` | Accepts Astro asset metadata alongside the existing Cloudinary source. Local pictures use AVIF, WebP, responsive widths and metadata-derived dimensions. |
| `src/components/primitives/ImagePlate.astro` | Local color interaction through CSS and native disclosure; compact experience variant; captions span the image width. |
| `src/pages/projects/[slug].astro` | Conditionally places one captioned image between metadata and overview. Gives the metrics landmark a distinct accessible name. |
| `src/pages/experience.astro` | Conditionally renders an image within each entry's metadata column. Missing descriptions fail the build. |
| `content/site.json` | Editorial descriptions and the accessible color-control label. |
| `src/lib/site.ts` | Validates descriptions against known project and experience slugs. |
| `package.json` | Adds the approved explicit Sharp dependency and includes local image captures in `pnpm shots`. |
| `pnpm-lock.yaml` | Promotes the existing Sharp version to a required direct dependency; no unrelated package upgrades. |
| `tests/local-images.test.ts` | Covers asset inventory, missing-image states, valid slugs, source size, optimized record pictures, index exclusion, and the arcade demo link. |
| `tests/e2e/local-images.ts` | Decodes lazy local images before layout measurement and screenshots. |
| `tests/e2e/local-images.spec.ts` | All-record CLS matrix, image coverage, formats, rest/hover/focus/touch states, axe and screenshots. |
| `tests/e2e/content-copy.ts` | Recognizes accessible labels composed from editorial descriptions. |
| `tests/e2e/projects.spec.ts` | Loads local images before existing checks and captures. |
| `tests/e2e/experience.spec.ts` | Loads local images before existing checks and captures. |
| `CLAUDE.md`, `AGENTS.md` | Records the deliberate local/Cloudinary split and explicit Sharp exception. |
| `docs/design-addendum.md` | Documents the existing color exception as applied to local evidence images and the compact sizing. |
| `docs/reference/local-images/*` | Two records in both registers at all three widths, hover captures, per-record CLS measurements, and all six Lighthouse results. |
| `docs/reference/projects/*`, `docs/reference/experience/*` | Refreshed captures of affected pages. |
| `docs/local-images-qa.md` | This report and links to evidence. |

`src/lib/image.ts`, design tokens, vault schemas, generated portfolio facts, deployment settings,
and client scripts are unchanged.

## Sources and choices

The selected dance-school image is the PNG, 1896 by 937, 189,821 bytes. Its navigation and text
are sharper than the JPEG, which also depicts a different layout. This is a visual-quality
choice, not a claim about which design was deployed most recently. The unselected JPEG is
retained locally under ignored `.astro/image-comparison/`.

Experience images are at most 128px wide, using the existing `--space-10` token. Their height
follows the source ratio. They sit below the dates inside the metadata column, without cropping.
The supplied Nearly Human wordmark has white lettering on a pale ground, so its lettering is
faint under the prescribed Paper filter. Its nearby organization name and alt text remain available.

All fourteen supplied project target slugs matched generated content. Experience shorthand was
resolved to these actual slugs:

| Original file | Generated experience slug |
| --- | --- |
| `bbs.jpg` | `ganglia-guardian-lab-ml-research` |
| `acm.jpg` | `acm-research-utd` |
| `emergence.jpg` | `emergence-ai` |
| `utdesignutd.jpg` | `ut-design-research-lab` |
| `cohortscience.jpg` | `cohort-science` |
| `nearlyhuman.jpg` | `manada-technologies-nearly-human` |

The six imageless entries are `dsa-in-c-plus-plus`, `portfolio-site`, `whack-a-mole-arduino`,
`irvl-robotics-research`, `sukha-foundation`, and `community-involvement`. The brief named five;
Portfolio Site is the sixth. Whack-a-Mole's existing demo link resolves to the requested
`https://youtu.be/YaHGjrEYhBc`; no iframe was added.

## Screenshots

Each record link opens a complete page, with nothing hovered. The hover links show the local
Pondr plate in color. Experience captures include all nine entries.

| Width / register | Pondr | CelestAI | Experience | Hover |
| --- | --- | --- | --- | --- |
| 375 / Paper | [View](reference/local-images/pondr-mobile-paper.png) | [View](reference/local-images/celestai-mobile-paper.png) | [View](reference/experience/mobile-paper.png) | [View](reference/local-images/pondr-hover-mobile-paper.png) |
| 375 / Plate | [View](reference/local-images/pondr-mobile-plate.png) | [View](reference/local-images/celestai-mobile-plate.png) | [View](reference/experience/mobile-plate.png) | [View](reference/local-images/pondr-hover-mobile-plate.png) |
| 768 / Paper | [View](reference/local-images/pondr-tablet-paper.png) | [View](reference/local-images/celestai-tablet-paper.png) | [View](reference/experience/tablet-paper.png) | [View](reference/local-images/pondr-hover-tablet-paper.png) |
| 768 / Plate | [View](reference/local-images/pondr-tablet-plate.png) | [View](reference/local-images/celestai-tablet-plate.png) | [View](reference/experience/tablet-plate.png) | [View](reference/local-images/pondr-hover-tablet-plate.png) |
| 1440 / Paper | [View](reference/local-images/pondr-desktop-paper.png) | [View](reference/local-images/celestai-desktop-paper.png) | [View](reference/experience/desktop-paper.png) | [View](reference/local-images/pondr-hover-desktop-paper.png) |
| 1440 / Plate | [View](reference/local-images/pondr-desktop-plate.png) | [View](reference/local-images/celestai-desktop-plate.png) | [View](reference/experience/desktop-plate.png) | [View](reference/local-images/pondr-hover-desktop-plate.png) |

## Measurements

`pnpm verify` passed: 306 unit tests, 157 browser tests, 18 shell tests, and the script budget.
The two existing browser skips are unchanged. The final run after the caption correction exited 0.
An intervening run had two tablet timeouts during a roughly forty-minute clock gap. The unchanged
rerun passed those checks in about two seconds each; timeouts and assertions were not relaxed.

`pnpm shots` passed: 124 production checks and 31 styleguide checks. The two existing skips in
each suite are unchanged. No axe rule was suppressed.

The CLS matrix measures every one of seventeen record pages after fonts and local images decode,
at three widths in both registers: 102 page measurements. Raw per-record values are in
`docs/reference/local-images/cls-*.json`. Every value is exactly zero, in both the focused run
and the complete screenshot suite.

Lighthouse used the existing mobile settings: 375 by 812, simulated throttling, three runs per
URL, with pessimistic assertions. These are local production-build measurements, not live-domain
measurements. Command:

```text
pnpm lh --collect.url=http://localhost:4323/projects/pondr/ --collect.url=http://localhost:4323/projects/celestai/
```

| Record | Performance, all runs | Accessibility, all runs | CLS, all runs | LCP range | TBT, all runs |
| --- | --- | --- | --- | --- | --- |
| Pondr | 100 / 100 / 100 | 100 / 100 / 100 | 0.000 | 1127.989 to 1129.676ms | 0ms |
| CelestAI | 100 / 100 / 100 | 100 / 100 / 100 | 0.000 | 1053.085 to 1129.929ms | 0ms |

All assertions passed, including the 1200ms LCP limit. Every image request succeeded.
First-view transfer was 58,539 bytes for Pondr and 109,558 bytes for CelestAI.
The [six unrounded measurements](reference/local-images/lighthouse.json) retain timestamps
and paths to the full local Lighthouse reports under ignored `.lighthouseci/`.

The complete script tags from all 32 built static pages, and hashes of emitted JavaScript files,
were compared before and after the change: identical. The [comparison record](reference/local-images/client-js.json)
includes the baseline commit and per-page script digests. The native color control adds zero client bytes.
The final budget remains 1.92 KiB of unique gzipped client code site-wide, with four unique inline
scripts and no external JavaScript assets. Project and experience pages each remain 0.67 KiB.

## Exceptions and interpretation

- The opening Cloudinary sentence conflicts with the explicit local-assets instructions that follow.
  The implementation follows the latter, preserving the separate archive service.
- The explicit Sharp exception was needed: Astro's generated prerender service failed with
  `MissingSharp` when Sharp existed only transitively. Version 0.35.4 is now direct. Automatic
  approval initially rejected the install, then approved it after the brief's exception and the
  build error were supplied as evidence.
- Existing editorial photographs on the home and work indexes are retained. The no-image instruction
  was interpreted as prohibiting project thumbnails, consistent with its card-grid rationale.
  The current canonical project index is `/projects`; `/work` already redirects there.
- The record audit found duplicate Results landmark names. The metrics region now references both
  the project title and Results heading, without changing visible copy or suppressing an axe rule.

## Asset inventory

No source exceeded roughly one megabyte or needed downscaling. The twenty sources add 3,366,279
bytes. The largest is `src/assets/projects/newt.png`, 701,234 bytes.

Overall repository growth, including the saved QA screenshots, measurements, code and this report:
Net added bytes: 15,746,881. This is net uncompressed Git blob growth against the baseline commit,
with the repository's line-ending normalization applied, rather than Git pack size.

| Source file | Bytes |
| --- | ---: |
| `src/assets/projects/arkos.jpg` | 105,683 |
| `src/assets/projects/autopm.jpg` | 60,399 |
| `src/assets/projects/celestai.png` | 563,629 |
| `src/assets/projects/ct-scan-reconstruction.jpg` | 104,807 |
| `src/assets/projects/devcopilot.png` | 103,553 |
| `src/assets/projects/edutube.png` | 116,862 |
| `src/assets/projects/icd-10-coding-assistant.png` | 431,952 |
| `src/assets/projects/matcha.jpg` | 33,822 |
| `src/assets/projects/newt.png` | 701,234 |
| `src/assets/projects/pocket-secretary.jpg` | 44,360 |
| `src/assets/projects/pondr.jpg` | 33,202 |
| `src/assets/projects/sai-meghna-dance-school.png` | 189,821 |
| `src/assets/projects/signlang-ai.png` | 320,909 |
| `src/assets/projects/typeshi.png` | 77,920 |
| `src/assets/experiences/acm-research-utd.jpg` | 47,002 |
| `src/assets/experiences/cohort-science.jpg` | 61,961 |
| `src/assets/experiences/emergence-ai.jpg` | 38,930 |
| `src/assets/experiences/ganglia-guardian-lab-ml-research.jpg` | 205,586 |
| `src/assets/experiences/manada-technologies-nearly-human.jpg` | 44,854 |
| `src/assets/experiences/ut-design-research-lab.jpg` | 79,793 |
