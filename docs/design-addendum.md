# Design System Addendum

**Status:** Extends `portfolio-design-system.md`. That document remains authoritative. Where
this file is silent, the original governs. Where this file speaks, it is because the original
did not cover the case.

**Section-rule visibility:** The requested site-wide revision supersedes this document's
visible full-width rules and header activation signature. `Rule` applies `opacity: 0` to its
`band` and `registered` variants, hiding both the base line and every pseudo-element, even
during theme changes. The one-pixel layout contribution and all `Band` padding remain intact.
This includes shared header/footer rules and rules around image bands. `within` rules, project
and hackathon row dividers, table borders, form fields and focus outlines stay visible.
The existing theme script and rule interface are unchanged. The styleguide demonstrates the
same invisible section rules and visible within-section separators as the published pages.

**Beyond (brief 9.4):** Each section has its own display on the shared grid. Photos: seven archive
tiles, grayscale at rest and colour under the pointer, around a count set as a tile of type. Music:
number one as a large cover with its rank and title beneath, two to five as ruled rows, all five ranks
in one muted numeral style, concerts as a strip of
tickets with dashed stubs. Film: a grayscale poster with the whole section beside it, the
other favorites as one slash-separated line at body size. Reading: spines on an ink rule, the favorite filled, lying flat as a stack on
phones. Off the screen: five equal ruled cells. Section labels carry no numbers
here, because the chart and the counts own the numerals. Album covers keep their original colors in
both registers, with no filter, crop, frame, link or hover effect. Files match the slugified album
title, never its rank. `Band` still owns all section padding.

Four things the original does not cover, all of them required by the build:

1. Dark mode (the original defines one register only)
2. Multi-page information architecture (the original specifies a single page)
3. The colophon instrument panel (a new component)
4. The photo archive (the original forbids color photography; the archive needs an exception)

---

## 1. The two registers: Paper and Plate

The original is a light-mode specification. Rather than inventing a second design, treat the
site as one document printed on two stocks.

**Paper.** Off-white, high-key, cobalt registration. This is the original document, unchanged.

**Plate.** The same layout printed as a photographic plate: warm near-black stock, low-key
imagery, bone ink, ember registration. Same grid, same type scale, same rules, same spacing,
same restraint. Nothing moves. Only the stock changes.

This is not an inversion and must not be implemented as one. An inversion produces
`#000` on `#fff`, which kills the grain, reads as an OLED gimmick, and violates the
original's core instruction that this is a physical-feeling artifact.

### Token set

Every token in the original keeps its name and its role. Only its value changes.

```css
:root,
:root[data-theme="light"] {
  /* PAPER */
  --paper: #f2f2f0;
  --white: #fafafa;
  --gray-100: #e5e5e3;
  --gray-300: #b8b8b6;
  --gray-500: #6b6b69; /* darkened from #777775, see contrast note below */
  --gray-700: #3a3a39;
  --ink: #050505;

  --accent: #315cff; /* cobalt */
  --artifact-a: #35a8ff; /* cyan, misregistration only */
  --artifact-b: #ff4b45; /* red, misregistration only */

  --noise-opacity: 0.04;
  --image-filter: grayscale(1) contrast(1.25) brightness(1.08);
}

:root[data-theme="dark"] {
  /* PLATE */
  --paper: #0b0a09; /* warm near-black. Never #000. */
  --white: #131211;
  --gray-100: #1c1a18;
  --gray-300: #3b3835;
  --gray-500: #8a8580;
  --gray-700: #c9c4bd;
  --ink: #ece7e0; /* bone */

  --accent: #ff6a4d; /* ember */
  --artifact-a: #35a8ff;
  --artifact-b: #ff4b45;

  --noise-opacity: 0.07;
  --image-filter: grayscale(1) contrast(1.15) brightness(0.82);
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    /* repeat the PLATE block verbatim */
  }
}
```

Note the rename: the original's `--black` becomes `--ink`, because in the Plate register it is
the lightest value on the page. Every other name survives. Do a project-wide rename once, at
the token layer, and never refer to a literal color anywhere else.

### Why the accent shifts from cobalt to ember

This is not taste. The original requires (section 2) that `--accent-blue` pass AA for normal
text, because it is the link color inside body copy. Measured contrast against the Plate
background `#0b0a09`:

| Color                       | Ratio on `#0b0a09` | Verdict                                |
| --------------------------- | ------------------ | -------------------------------------- |
| `#315cff` cobalt, unchanged | **3.87**           | Fails AA for body text                 |
| `#6b8cff` cobalt, lifted    | 6.42               | Passes, but reads as a different brand |
| `#ff6a4d` ember             | **6.99**           | Passes                                 |

Cobalt cannot survive the move to a dark stock without being lightened into a color that no
longer reads as the same accent. Ember passes cleanly, and it is the register the darkroom
metaphor asks for anyway. The two accents are siblings, not a brand change: both are the
single functional color, both appear in the same six permitted places, both are held under
the same ten percent ceiling.

### Verified contrast, both registers

| Role                                | Paper | Plate |
| ----------------------------------- | ----- | ----- |
| Body copy on ground (`--gray-700`)  | 10.16 | 11.41 |
| Headings on ground (`--ink`)        | 18.18 | 16.08 |
| Metadata on ground (`--gray-500`)   | 4.76  | 5.41  |
| Accent on ground                    | 4.56  | 6.99  |
| Rule color on ground (`--gray-300`) | 1.77  | 1.70  |

The rule color fails as text in both registers, which is correct and intentional. The original
already forbids using `--gray-300` as a text color. That prohibition now has a number behind it.

### Metadata was darkened, and why

The original specifies `--gray-500: #777775`, which measures **4.00** on paper and fails AA for
normal text. The original acknowledges this and works around it by restricting the color to 10px
to 12px uppercase metadata and requiring meaningful strings to be paired with a darker element.

That workaround is not enough here, for a reason specific to this build: the colophon page
publishes the site's real Lighthouse accessibility score. Suppressing an axe rule to reach 100
would make the number on the page a lie, and a site whose stated premise is that every number on
it is traceable cannot ship a suppressed score.

So the token is darkened to `#6b6b69`, which measures **4.76** and passes. The ramp still separates
cleanly (metadata 4.76, body 10.16, ink 18.18) and the color still reads as metadata rather than as
body copy.

The plate register needs no change; `#8a8580` already measures 5.41.

**No axe rule is suppressed anywhere on this site.** If a contrast violation appears, the token
changes.

### What changes and what does not

Changes between registers: the seven neutrals, the accent, noise opacity, image filter.

Does not change: grid, spacing scale, type scale, tracking, leading, rule weights, motion
timings, component structure, copy, image crops, layout at any breakpoint.

If a component needs a structural change to work in the other register, the component is wrong.
Fix the component, not the theme.

---

## 2. The exposure control (theme toggle)

The toggle is an editorial control, not a UI widget. No sun icon. No moon icon. No sliding pill.

**Form.** In the header band, in the technical metadata cluster (columns 8 to 12), a two-stop
control set in `.meta`:

```
EXPOSURE   ■ PAPER   □ PLATE
```

Each 6px square shows its own register's ground with a 1px ink border in both themes.
The selected label uses full ink and the other label is muted. Stop labels are 10px uppercase at 0.12em tracking, matching
every other metadata string on the page. No border, no fill, no background on the control itself.

**Semantics.** A `<fieldset>` with two `<input type="radio">` and real `<label>` elements, or a
single `<button role="switch" aria-checked>`. Either is acceptable; a radio pair is preferred
because the two states are named rather than on/off. Focus outline is the required 1px accent
outline at 2px offset. Keyboard operable with arrow keys (radio) or Space (switch).

**Transition.** One crossfade of the whole document via the View Transitions API, 180ms, linear.
Feature-detect; where unsupported, the swap is instant, which is a correct outcome and not a
degradation.

Do not transition color on individual elements. A `transition: background-color 300ms` on `*`
repaints the entire tree, produces visible tearing on long pages, and is the single most common
way this effect is done badly.

**Signature.** On activation only, the registration artifact fires once across the header rule:
the cyan and red offsets separate to 1px and return over 120ms linear. This is the original's
section 9 aberration, spent on the one interaction that deserves it. It fires once per toggle,
never on load, never on hover of the control, and not at all under `prefers-reduced-motion`.

**No flash.** A blocking inline script in `<head>`, before any stylesheet, reads
`localStorage.theme` then `matchMedia('(prefers-color-scheme: dark)')` and stamps `data-theme`
on `<html>`. This must run synchronously. Any implementation that sets the theme in a React
effect will flash, and a flash on load is a rejection-checklist failure even though the original
does not list it.

---

## 3. Information architecture

See sections 6 and 8 for the homepage and shared header.

| Route          | Name       | Contents                                                                                                                            |
| -------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/` | Home | Photographic hero, statement, journey, selected work, postcards and footer. |
| `/projects` | Work | Four featured projects, then the rest in four filterable groups. See section 11. |
| `/projects/[slug]` | Record | One static page per published project. |
| `/experience`  | Experience | Three bands. Seven research and professional roles reverse-chronological, then leadership and community, then the full skills inventory. No numbering: the roles overlap in time. |
| `/hackathons`  | Hackathons | Every hackathon with event, date, placement, team size, and the project produced. Genuinely enumerated, so numbering is legitimate. |
| `/archive`     | Archive    | The photo archive, organised by location.                                                                                           |
| `/contact`     | Contact    | Email form, links, and the agent connection block.                                                                                  |
| `/colophon`    | Colophon   | The instrument panel, technical colophon, verification legend.                                                                      |

**Navigation.** The header band carries `WORK / EXPERIENCE / HACKATHONS / BEYOND / CONTACT` in
`.meta`, right-aligned in columns 8 to 12, with the exposure control beneath. `COLOPHON` appears
in the footer only, because that is where a colophon belongs.

The current route is marked with a filled square preceding the label, independent of the exposure swatches.

**Page rhythm.** Every page opens with the same header band and the same full-bleed `--ink` rule
beneath it. Every page closes with the colophon footer. Between them, each page is a sequence of
bands separated by rules. This repetition is the system. Do not vary it per page to make a page
feel special.

**Section rhythm is the known failure point.** The original warns about this in section 15. Every
band gets its vertical padding from a single shared component, never from a per-page class. There
is exactly one place in the codebase where `--space-9` and `--space-10` are applied as section
padding.

**Redirect.** The current site has a hidden `/classified` route holding the photo archive. It may
be linked externally. Add a permanent redirect `/classified` to `/archive`.

---

## 4. The colophon instrument panel

A new component, and the site's one memorable interaction. It is informative rather than
decorative: the site reports on itself in real, checkable numbers.

### 4a. Per-page footer line

Every page carries a single `.meta` line in the colophon footer:

```
THIS PAGE   LCP 612MS   JS 31.4KB   CLS 0.000
```

Measured live in the visitor's own browser. This is the memorable element. It appears on all
eight routes and costs one line of 10px metadata.

### 4b. Full panel at `/colophon`

Three columns of dense metadata, per the original's section 13.6 footer structure.

**Measured, live, client-side:**

- LCP, INP, CLS, TTFB for the current page, via `PerformanceObserver`
- Transfer size and JavaScript bytes for the current route, summed from
  `performance.getEntriesByType('resource')` using `encodedBodySize`
- Font load time

**Baked at build, from CI and Vercel environment:**

- Commit SHA, short, linked to GitHub
- Build timestamp, Next version, Node version
- Route count, project count, experience count, image count
- Lighthouse performance, accessibility, best-practices, and SEO scores from the last CI run,
  read from a committed JSON that CI writes

**Static, editorial:**

- Typeface and the fallback actually used
- Grid specification
- The verification legend: what `verified` and `estimated` mean in the source vault
- Build year

### Constraints

- Numbers render in `font-variant-numeric: tabular-nums` with a reserved character width.
  A number updating from `612` to `1204` must not shift a single pixel. Zero CLS from the
  instrument is a hard requirement; an instrument that degrades the thing it measures is a joke
  at the site's expense.
- Measurement is deferred behind `requestIdleCallback` and dynamically imported. Total
  main-thread cost under 5ms.
- Every API is feature-detected. Safari does not report INP the same way. A missing metric
  renders as an em-width dash in `--gray-500`, never as `NaN`, `undefined`, `0`, or a spinner.
- No metric is ever presented as better than it is. If Lighthouse drops to 91, the page says 91.
  The entire value of this component is that it is falsifiable.

---

## 5. The photo archive: a documented deviation

The original, section 7, states images are never full-color photography. That rule protects the
interface. The archive is not interface; it is the object the interface displays.

**The deviation, stated precisely:**

- At rest, in the grid: grayscale per the original's filter. Unchanged.
- On hover or focus of a single tile: that tile returns to full color over 120ms linear.
  No scale, no shadow, no lift. Only saturation.
- In the lightbox: full color.
- Project record images use the same grayscale rest state and 120ms linear return to color
  on hover or keyboard focus. Clicking or tapping follows the live site, demo video, or repo,
  in that order of availability. With no destination the image is not a control. Contrast
  and brightness retain the active register's values. There is no scale, shadow, lift or border change.
- Editorial index plates remain grayscale, always. The complete projects index has no thumbnails.

Local project plates sit in the record's title band (brief 9.6): the right half of the grid (7 to
the edge of twelve on desktop, 5 to the edge of eight on tablet), top edge on the name's, with a
left-aligned Meta caption. The name and tagline take the left half. On phones the image follows the
tagline at the full content width. Records without an image keep the name and tagline alone. Height still follows the source ratio, without cropping. Editorial index plates retain section 9's six-column geometry.
Experience is text-only. The revision introduces neither a primitive nor client JavaScript.

Rationale: an archive whose contents are permanently desaturated is a worse archive. Color is the
record. Restricting it to interaction keeps every static screenshot of the site compliant with the
original's neutral ratio, which is the property section 2 actually protects.

This is the only deviation from the original in the entire build. It is not license to introduce
color anywhere else.

**Layout.** CSS Grid with per-item column and row spans computed from each image's aspect ratio,
plus `grid-auto-flow: dense`. No masonry library. Masonry libraries are JavaScript, they measure
in a layout loop, and they are a direct cause of the lag this site is not permitted to have.

**Lightbox.** Native `<dialog>`. Keyboard navigation with arrow keys and Escape. Focus trapped by
the element's own semantics. Roughly 1KB of inline script. No library.

**Images.** Every image carries explicit intrinsic width and height. Cloudinary serves AVIF with a
WebP fallback. A blurred low-quality placeholder is generated at build time. Cumulative layout
shift from images is zero, not small.

---

## 6. Homepage (brief 9.0)

Brief 9.2 extends the monochrome background treatment to the title bands of Work,
Experience, Hackathons, Beyond, Contact and Archive. Each uses its own archive
photograph spanning at least the first viewport, cropped to cover behind the
transparent masthead and title. The selected register supplies the photo filter
and a scrim protects the text. Cloudinary delivers separate crops for viewport
shapes at the archive's normal quality. Backgrounds have no hover response or
visible caption.
Body content starts in the next section, on plain stock below the photo.

These six layout decisions apply only to the homepage.

1. The birds photograph fills the opening viewport, cropping to cover without
   distortion. The linked wordmark uses the row-title scale.
2. The header is fully transparent with no gradient. Use heavier type and full
   ink for the masthead metadata.
3. Background photographs always stay monochrome and never respond to hover.
   Foreground images are monochrome at rest. Hover reveals only the image under
   the pointer, preserving register brightness and contrast. Use a 120ms linear
   transition, instant with reduced motion. The homepage photograph, name and header
   always use Plate. The interests box follows the selected register along with
   the caption, page content and other routes.
4. The two shipped products lead Selected work. The current research follows
   without a frame, using a small label, row title, problem, idea and project link.
5. The postcard panel eases from vertical into horizontal travel and back again
   as the reader scrolls. Keyboard, touch and Previous and Next remain available. With reduced
   motion, without script, or below 768px, use native scrolling and scroll snap without pinning;
   on a phone, page-driven travel left cards at arbitrary offsets and a tall empty track (brief 9.1).
6. The text-only journey heading sticks beside the five stops on wide screens.
   The final stop uses an accent marker and label.

The name sits on the left above a right-aligned interests box. One italic line of copy wraps inside the frame without a separate label. On short screens the box moves below the photo: below 540px tall, or on phones below 620px
(660px under 375px wide), measured in brief 9.1 so a phone browser's ~660px viewport keeps the box
on the photo. Below 768px the statement uses the full content width and journey photos use a 16:9
frame instead of 4:3. The figure caption follows the photo.
On plain ground the bands run 01 / Statement, 02 / Selected work (ending in a
"View all work" link to /projects/), 03 / About,
04 / Postcards, followed by the shared colophon. The first statement paragraph
uses the row-title scale.

---

## 7. Additions to the rejection checklist

The original's seventeen items all still apply, in both registers. Add:

- [ ] The theme flashes on load, in either direction
- [ ] Theme change animates individual element colors rather than one document crossfade
- [ ] Any color is written as a literal rather than a token
- [ ] A component changes structure, and not only color, between registers
- [ ] The instrument panel causes any layout shift when a number updates
- [ ] A missing metric renders as `NaN`, `undefined`, `0`, or a spinner
- [ ] Color appears on resting homepage, project or archive images, or spreads beyond the active image on interaction
- [ ] The exposure control has acquired an icon
- [ ] Section padding is set anywhere other than the single shared band component

---

## 8. Header band arrangement (supersedes section 13 item 1 of the original, and the navigation placement in section 3 above)

The original's section 13 item 1 reads: "Name at left, columns 1 to 4. Technical metadata across
columns 8 to 12." Section 3 above adds that the navigation is "right-aligned in columns 8 to 12,
with the exposure control beneath."

Built literally, that stacks four things down the right side -- three side-by-side metadata
clusters, then the nav, then the exposure control -- and puts the rule below all of it. It measured
**244px at 1440** to carry five short lines of 10px metadata, and it read bottom-heavy: the
heaviest element on the page after the hero was a block of gray reference text.

Revised arrangement. Two columns, two rows:

```
Karthik Yammanur                    WORK / EXPERIENCE / HACKATHONS / BEYOND / CONTACT
COMPUTER ENGINEERING                                   EXPOSURE  ■ PAPER  □ PLATE
UT DALLAS
RICHARDSON, TX
MAY 2028
──────────────────────────────────────────────────────────────────────────────────
```

- The **navigation moves to the top right**, onto the name's row.
- The **metadata moves under the name**, on the left, as a compact stack of one line per entry.
- The **exposure control sits under the nav**, still right-aligned.
- The **rule closes the band directly beneath**, with no trailing space.

The header omits relocation and edition metadata.

**The metadata labels are accessible names, not printed lines.** Printing `EDUCATION` above
`MAY 2028` doubles the block's height to restate what the value already says, which is rejection
checklist item 13 -- "an uppercase eyebrow label sits above a heading that says the same thing".
The `<dt>` elements remain in the markup and remain announced; only their visual box is removed.
This is the one place on the site where a `.meta` label is not printed, and it is deliberate.

**Both halves of `display_role` are printed, on their own lines** -- the degree above the school,
rather than the single combined string. Each line carries one fact.

**The name is a link to `/`.** A real `<a href="/">` with the standard focus ring, no underline at
rest, and no special case on `/` itself -- a link to the current page is harmless, and branching on
it buys nothing. It carries transparent padding to the 44px tap target required by section 12; the
visible type is unchanged.

Below 768px the four-column grid has no room for two columns, so the band stacks in document order:
name, nav, metadata, exposure. The navigation wraps rather than overflowing, left-aligned with the
name, and its separators are **trailing** so a wrapped line never begins with a glyph. The four
metadata values sit as two pairs on two lines, and the band's row gap drops to `--space-1`: the
nav and exposure control already carry 16px of transparent tap padding (brief 9.1).

### Footer

The same problem and the same fix. `CONTACT AND LINKS` ran six entries down a column of a third of
the width while the remaining two thirds sat empty, setting the band's height from its narrowest
content -- **554px at 1440**.

Contact and links now take the **full grid width as one wrapping row**, with the stack inventory and
technical colophon sharing the row below it from 768px up. Stack Inventory stays on the left;
only Technical Colophon aligns its heading and text to the right edge of the grid. Below 768px
the groups stack, all left-aligned, with `--space-5` between them; the address takes its own line
and the five short links sit three to a row (brief 9.1). Contact links and the Georgia italic
closing line retain their existing alignment. Spacing still comes from the grid tokens and `Band`.

### Band rhythm

Both chrome rhythms drop one rung on the spacing scale. `header` is `--space-5 --space-4` from
768px (was `--space-6 --space-5`); `footer` is `--space-7` (was `--space-8`). They remain set in
`Band` and nowhere else. The header and the footer are navigation and reference, not content, and
the content bands they bracket keep `tight` and `loose` untouched.

HeroTitle supplies the only homepage h1 and the hover aberration. Its two lines sit directly on the photograph above the rule-framed interests box filled with the selected ground.

## 9. Measured image plate on the projects index

The original proposal said: "Break the index once with a full-bleed high-key grayscale image plate spanning
columns 1 to 12." Section 6 above repeats it, and so does the `/` row of the section 3 table.

Full bleed assumed a wide, shallow photograph. The archive's frames are 4:3, and at 4:3 edge to edge
on a 1440px viewport is **1080px tall** -- one photograph occupying more vertical space than the
hero, the statement, and three index rows combined. The plate stopped reading as a break in the
index and became the page.

Three intermediate versions were wrong, and all three are recorded because each fix broke the one
before it:

1. A fixed `min(520px, 60vh)` frame with `object-fit: cover` gave the right amount of page and
   **cropped the photograph** -- on the birds frame it cut the water off entirely, which is most of
   the subject.
2. Removing the crop showed the whole frame and gave back the **1080px wall**.
3. Capping the height fixed the wall, but the picture then ended wherever its own ratio put it --
   715px at 1440, on no column line -- so it read as **misaligned** against the index rows above and
   below it, even though every left edge matched.

**What ships: the plate is placed on the grid and the picture fills its columns.** Width is the only
constraint; height follows from the intrinsic ratio. Nothing is cropped, nothing is letterboxed, and
the right edge is a column line like everything else on the page.

The plate takes **six columns, centred** from 768px up -- columns 2 to 8 at tablet, 4 to 10 at
desktop -- and the full four below that, where a phone has nothing to spare. On a 4:3 frame at 1440
that is 698px wide and 524px tall, about a third of the viewport: a break in the index rather than a
page of its own. It is also centred vertically, with `--space-7` above and below, so it sits between
the two rules that bracket it rather than against the upper one.

The empty columns either side are deliberate. Rejection checklist item 7 fails a page where "every
section fills all 12 columns", and three empty columns on each side is the plainest way not to.

**On centring.** Rejection checklist item 6 fails a build where *every* section is centred. This is
one plate among left-aligned bands -- the hero, the statement, and every index row still start on
column one -- so the centring reads as contrast against that grid rather than a replacement for it.
The caption is centred under the image for the same reason: it belongs to the picture, and a
left-aligned caption under a centred plate would look like a mistake.

**No raw pixel heights.** An earlier version capped the height at 320/420/520px, which needed a
documented exception to the spacing scale. Sizing by columns removes it: the only numbers left in
this component are the grid arithmetic Container already owns.

**`width: 100%` on the picture, not `object-fit`.** Contain inside a fixed box shows the same
picture but leaves the box's unused area beside it, which renders as grey bars and reads as a border
this design does not have. Sizing the element and letting the ratio supply the height leaves no
unused area at all.

`tests/e2e/home.spec.ts` asserts the picture's right edge against column arithmetic derived from the
viewport, so a future change that puts it back on an arbitrary pixel fails the build rather than
looking slightly wrong.

The `--ink` rule above the plate still spans the full viewport. The rule is band structure; the
photograph is content.

---

## 10. Body size and project records

The project-page brief raised `--text-body` from 15px to 17px on every page. Leading (1.5),
tracking (0), and the 62ch measure are unchanged, so line length stays near 62 characters and the
tight-to-loose tracking inversion holds. This supersedes the 15px in section 3 of the original.

A project record's body is the vault's `## On the site` section only. Its `###` subsections sit in
one band. The space before a subsection heading (`--space-8`) is several times the space after it
(`--space-3`), so a heading belongs to the text below it. Repository, demo, and live-site links are
bordered controls directly under the metadata. The article column runs from the prose column to
the content edge; text stays at the 62ch measure, and the extra width holds diagrams. Diagrams are
static SVG coloured from the tokens: 1px strokes, square corners, body-size labels. A diagram is
always wholly visible (brief 9.6): it shrinks to its column and never scrolls. If fitting a phone
would push its labels below `--text-meta`, extraction draws a second, top-to-bottom SVG and CSS
swaps it in below 1024px. Inline `code` stays in the body face at `--ink` with no ground, because the
site has no monospace token.

---

## 11. The work page (brief 9.7)

`/projects/` ranks its projects. The vault decides how: a note has `work_featured` (its position in
Selected work) or `work_group` (its group under Everything else), never both and never neither.
Within a group, awarded work leads and coursework closes, newest first between.

- Featured entries are two across from 1024px, picture beside text at 768px, one column on a phone.
- From 1200px a group's name takes columns 1 to 3 and its rows take 4 to 12.
- Pictures sit in a 16:9 frame, cropped from the top left. A project with no image shows its own
  diagram, or a typographic cover set from its name and stack. Both sit on the ground inside a 1px
  `--gray-300` rule: an exception to section 7 of the original, because without an edge they do not
  read as pictures. A screenshot at `src/assets/projects/<slug>.*` replaces either.
- The filter is a radio group read by `:has()`. It uses no JavaScript, and without `:has()` the
  controls are hidden and every group shows.
- Every picture is lazy and held for 300ms, like the Beyond mosaic. The inline diagram is held too:
  laid out during first paint, it delayed the font swap and shifted the header navigation in 25 of 80
  loads, against 0 of 80 held. The title band fills the first
  viewport, so no picture is the LCP element. Lighthouse, mobile, 3 runs each, LCP limit 1250ms:

  | Version | LCP ms |
  |---|---|
  | First picture eager with high priority, no hold | 1438, 1433, 1438 |
  | First picture eager with high priority, all held | 1359, 1359, 1359 |
  | All lazy, all held (kept) | 1213, 1212, 1206 |
