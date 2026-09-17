# Portfolio Design System Reference

**Project:** karthikyammanur.me, personal portfolio
**Aesthetic:** Swiss editorial / print-to-web / refined brutalism
**Status:** Design reference. Hand this to a build agent as the single source of truth for visual decisions.

**Section-rule visibility override:** Full-width section, header, footer and image-band rules
are now invisible in both registers, including their registration and activation artifacts.
Retain their geometry and section spacing. Within-section row separators remain visible.
This requested revision supersedes the visible full-width rules described below; see
`design-addendum.md`, "Section-rule visibility".

**Album artwork exception:** Beyond's three ranked album covers retain their original colors
in both registers. They are square, uncropped images beside the album text, without frames,
cards or interaction. This exception is limited to album artwork; other image treatments remain.

---

## 0. How to use this document

This is a specification, not a mood board. Every value here is a decision, not a suggestion. Where a number is given, use that number. Where an option is given (font fallbacks, for example), pick the first one available and note which was used.

If a decision is not covered here, resolve it in the direction of: **more restraint, more structure, less color, less decoration.**

The one rule that overrides everything: this is not a retro website. It is a highly structured modern editorial website that intentionally behaves like a scanned piece of printed matter. If a change makes it read as a nostalgia pastiche (VHS scanlines, CRT curvature, marquee tags, Comic Sans irony), it is wrong.

---

## 1. Design direction

The design language, stated as a list of influences:

- Editorial, art-direction-heavy landing page
- Swiss / International Typographic Style grid
- Neo-brutalist influence, but refined
- Minimal UI with maximal typographic presence
- Monochromatic interface
- Archival / analog-digital aesthetic
- Y2K experimental web influence
- Print-to-web visual language
- High-contrast, low-color design system
- Deliberately imperfect rendering

**The one-sentence brief:**

> A monochromatic Swiss editorial interface on a rigid responsive grid, using oversized neo-grotesque typography, thin technical rules, generous negative space, high-key grayscale imagery, off-white paper tones, subtle scan and grain noise, and restrained cyan/red RGB misregistration to create an analog-print-meets-early-digital aesthetic.

**The longer version:**

> A contemporary editorial website that was designed digitally but looks like its source material was printed on an old office printer, scanned at low resolution, and carefully reconstructed into a modern responsive interface.

**Signature element.** The signature is the collision of poster-scale typography with hairline technical rules and large empty space. Boldness is spent there. Everything else (controls, metadata, imagery, motion) stays quiet and disciplined. Do not add a second signature.

---

## 2. Color system

The palette is built around off-white and grayscale, with blue as an accent rather than a conventional brand color.

```css
:root {
  --paper:      #f2f2f0;  /* page background */
  --white:      #fafafa;  /* raised or inset surfaces, sparingly */
  --gray-100:   #e5e5e3;  /* faint fills, disabled states */
  --gray-300:   #b8b8b6;  /* secondary rules, dividers within a band */
  --gray-500:   #777775;  /* metadata, captions, labels */
  --gray-700:   #3a3a39;  /* body copy on paper */
  --black:      #050505;  /* headings, primary rules */

  --accent-blue: #315cff;  /* the only functional accent */
  --accent-cyan: #35a8ff;  /* misregistration artifact only */
  --accent-red:  #ff4b45;  /* misregistration artifact only */
}
```

### Distribution

**90 to 95 percent neutrals. 5 to 10 percent spectral accent.** This ratio is not approximate. If a screenshot of any viewport shows more than a tenth of its area in color, the balance is wrong.

### Where blue is allowed

- 1px borders and rules
- Hover and focus states
- Tiny metadata and label text
- Decorative registration lines
- Selected and active states
- Occasional typographic artifacts

### Where blue is not allowed

- Large filled buttons
- Card or section backgrounds
- Gradients of any kind
- Icon fills at large sizes
- More than one blue element competing in the same viewport band

### Cyan and red

These two exist only as chromatic aberration artifacts (section 9). They never appear as flat UI color, never as text color at rest, never as a border. If cyan or red appears anywhere in a static screenshot with no hover active, something has gone wrong.

### Contrast requirements

- `--gray-700` on `--paper` for body copy: passes AA.
- `--gray-500` on `--paper`: use only at 10px to 12px uppercase metadata, and never for anything a user needs to act on. If a metadata string carries meaning (a status, a date), pair it with a `--gray-700` or `--black` element that carries the same meaning.
- `--accent-blue` on `--paper`: passes AA for normal text. Use it for links inside body copy.
- Never place `--gray-300` text on `--paper`. It is a rule color, not a text color.

---

## 3. Typography

Typography is structurally dominant. It carries the personality of the page. Everything else is scaffolding around it.

### Families

**Primary (everything).** A neo-grotesque, in preference order:

1. Neue Haas Grotesk Display / Neue Haas Grotesk Text (licensed)
2. Helvetica Now Display (licensed)
3. Helvetica Neue (system, macOS)
4. Archivo (free, Google Fonts, closest free neo-grotesque with real tight-tracking behavior)
5. Helvetica, Arial (final fallback)

Avoid rounded contemporary UI faces (Poppins, Nunito, Circular, DM Sans). Avoid Inter and Roboto: they are legible but characterless here and read as a default rather than a decision. Avoid Space Grotesk, which is the overused "distinctive" pick.

The type should feel **neutral, compressed, authoritative, editorial.**

**Secondary (accent only).** An italic serif:

```css
.editorial-serif {
  font-family: Georgia, "Times New Roman", serif;
  font-style: italic;
  font-weight: 700;
}
```

Instrument Serif italic is an acceptable substitute if a webfont is preferred. The serif is not a second brand font. It is an editorial accent used against the dominant grotesque, in three places at most on the page: one hero subline, occasional emphasis inside body paragraphs, one colophon line. Never a heading. Never a button. Never a nav item.

### Scale

```css
/* Display, hero */
.hero-title {
  font-size: clamp(4rem, 10vw, 12rem);
  font-weight: 700;
  line-height: 0.85;
  letter-spacing: -0.06em;
}

/* Section heading */
.section-title {
  font-size: clamp(2rem, 4vw, 3.5rem);
  font-weight: 700;
  line-height: 0.95;
  letter-spacing: -0.04em;
}

/* Project title, index row */
.row-title {
  font-size: clamp(1.25rem, 2vw, 2rem);
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.03em;
}

/* Body */
.body {
  font-size: 15px;
  line-height: 1.5;
  letter-spacing: 0;
  color: var(--gray-700);
  max-width: 62ch;
}

/* Metadata, labels, technical strings */
.meta {
  font-size: 10px;
  line-height: 1.4;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--gray-500);
}
```

Rules that follow from the scale:

- Tracking tightens as size increases. Display type is at -0.06em. Body is at 0. Metadata is at +0.12em. This inversion is a core part of the look.
- Leading tightens as size increases. Display at 0.85. Body at 1.5.
- Body line length stays under 80 characters, ideally near 62.
- Display headings are set in sentence case or uppercase, chosen per element and then applied consistently. Do not mix.
- No single-word color or italic accents inside a headline. If a headline needs emphasis, it gets a rule beneath it, not a colored word.

### Uppercase labels

Uppercase labels are part of this system (they are the technical-metadata voice of the archival aesthetic), but they are only applied to genuine metadata: status, location, date, stack, index number, file-type strings. They are never used as decorative eyebrows above a heading that already says the same thing.

---

## 4. Grid

This is the most important structural translation. A rigid 12-column grid, not a loose marketing stack.

```css
.container {
  width: min(100% - 32px, 1440px);
  margin-inline: auto;

  display: grid;
  grid-template-columns: repeat(12, 1fr);
  gap: 12px;
}
```

Elements are deliberately positioned across the grid. Asymmetry is intentional. Empty columns are content.

Reference band layout:

```
┌──────────────────────────────────────────────┐
│                                              │
│  TITLE                                       │
│                                              │
│                 SUBTITLE                     │
│                                              │
├──────────────────────────────────────────────┤
│                                              │
│                                              │
│              LARGE IMAGE                     │
│                                              │
│                                              │
├──────────────────────────────────────────────┤
│  META       DESCRIPTION             INDEX    │
└──────────────────────────────────────────────┘
```

Working conventions:

- A section label sits in columns 1 to 3. Its body copy sits in columns 6 to 11. The gap between them is the design.
- Full-bleed elements (rules, image plates) span 1 to 12 and break out of the container padding where appropriate.
- No section is centered by default. Centering is a specific decision made once, if at all.
- Alignment is left, flush, ragged right. No justified text.

**The layout should feel engineered, not organically stacked.** If a section could be dropped into any other website unchanged, it is not doing its job.

---

## 5. Rules, not cards

Structure comes from horizontal rules. Nothing is boxed into a card.

Wrong:

```
┌──────────────┐
│ Card         │
│ Card content │
└──────────────┘
```

Right:

```
────────────────────────────────────

CONTENT

────────────────────────────────────
```

```css
.rule {
  height: 1px;
  background: var(--black);
  border: 0;
}
```

### Registration rule

On a small number of rules (two to four across the whole page, no more), layer a second offset line in blue. This is what starts to read as print misregistration.

```css
.rule--registered {
  position: relative;
}

.rule--registered::after {
  content: "";
  display: block;
  height: 1px;
  background: var(--accent-blue);
  transform: translateY(3px);
}
```

Rule hierarchy:

- `--black` 1px: primary band separators.
- `--gray-300` 1px: separators within a band (rows of an index).
- `--accent-blue` offset: registration accent, used sparingly.

Vertical rules are permitted as column dividers in dense metadata footers only.

---

## 6. Spacing

A strict scale, applied with print-layout rhythm.

```css
:root {
  --space-1:  4px;
  --space-2:  8px;
  --space-3:  12px;
  --space-4:  16px;
  --space-5:  24px;
  --space-6:  32px;
  --space-7:  48px;
  --space-8:  64px;
  --space-9:  96px;
  --space-10: 128px;
}
```

No arbitrary padding values. Every gap resolves to a token.

The governing principle is contrast: **very large whitespace against very tight typography.**

```
                    HUGE EMPTY SPACE




TITLE
TITLE
TITLE


────────────────────────────


small metadata
```

Section vertical padding sits at `--space-9` or `--space-10` on desktop. Type inside a block sits at `--space-2` or `--space-3`. Do not fill available area. Emptiness is the point, and it is the first thing an agent will erode without being told not to.

---

## 7. Image treatment

Never full-color photography. Images read as high-key monochrome editorial print.

```css
.image {
  filter:
    grayscale(1)
    contrast(1.25)
    brightness(1.08);
  display: block;
  width: 100%;
}
```

Texture is layered on through a pseudo-element:

```css
.image-wrapper {
  position: relative;
  overflow: hidden;
}

.image-wrapper::after {
  content: "";
  position: absolute;
  inset: 0;
  background-image: var(--noise);
  opacity: 0.12;
  mix-blend-mode: multiply;
  pointer-events: none;
}
```

The intended read: **digital image, printed, scanned, put back onto the website.**

Images are never rounded, never shadowed, never given a border on all four sides. A caption sits beneath in `.meta`, left aligned to the image edge.

---

## 8. Grain and noise

A global noise layer, kept extremely subtle.

```css
body::before {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  background-image: var(--noise);
  opacity: 0.04;
  z-index: 9999;
}
```

### Generating the noise

Do not reference an external `noise.png`. Generate it inline so there is no asset dependency and no load flash:

```css
:root {
  --noise: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E");
}
```

Tune `baseFrequency` between 0.65 and 0.9. Higher is finer.

The calibration target:

- Not: "look at my cool VHS effect."
- Yes: "why does this website feel slightly physical?"

That is the difference between intentional texture and a gimmick. If the grain is visible as grain at a glance, halve the opacity.

Performance note: the fixed overlay covers the viewport at all times. Keep it a single element, keep `pointer-events: none`, and do not animate its opacity on scroll.

---

## 9. Chromatic aberration

RGB channel separation is reserved, not sprayed. Permitted on:

- Headings
- Hover states
- Image edges
- Rules
- Animated transitions
- Small decorative elements

```css
.title {
  position: relative;
}

.title::before,
.title::after {
  content: attr(data-text);
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 120ms linear, transform 120ms linear;
}

.title::before {
  color: var(--accent-red);
  transform: translateX(0);
  clip-path: inset(0 0 50% 0);
}

.title::after {
  color: var(--accent-cyan);
  transform: translateX(0);
  clip-path: inset(50% 0 0 0);
}

.title:hover::before {
  opacity: 1;
  transform: translateX(-1px);
}

.title:hover::after {
  opacity: 1;
  transform: translateX(1px);
}
```

Interaction model:

```
normal
     ↓
hover
     ↓
RGB channels separate slightly
     ↓
return
```

This makes the aesthetic part of the interaction model rather than decoration.

Constraints:

- Offset never exceeds 1px on desktop, 0 on touch (no hover state to return from).
- The base text stays `--black` and fully legible at all times. The artifacts are additive.
- Requires `data-text` on the element, duplicating the visible string. Screen readers should not read it twice: the pseudo-elements are decorative and are not announced, which is correct behavior, but confirm no duplicate text is exposed.
- One aberrating element per viewport band. Never a whole page of jittering type.

---

## 10. Motion

Sharp, mechanical, restrained.

```css
transition:
  transform 120ms linear,
  letter-spacing 120ms linear;
```

Linear easing. 120ms. Displacements of 1 to 2px.

Permitted interaction effects:

- 1 to 2px translations
- Text distortion (letter-spacing opening slightly)
- Border movement
- Color channel separation
- Underlines appearing
- Grid elements shifting
- Image contrast changing
- Subtle noise intensification

Forbidden:

- Springy or bouncy easing
- Scale-up on hover
- Soft shadows appearing on hover
- Parallax
- Scroll-jacking
- Fade-and-slide-up on every section (the generic default)

**Page load:** one orchestrated reveal, not scattered effects. Content bands reveal top to bottom via staggered `animation-delay` at 60ms intervals, opacity 0 to 1 with a 4px upward translate. This happens once, on load. Nothing re-animates on scroll.

The interface should feel almost instrument-like.

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

Reduced motion disables the load reveal and the aberration transition. The static design must be complete without either.

---

## 11. Controls and UI

Controls look like editorial controls, not contemporary SaaS UI.

Wrong:

```
╭─────────────────╮
│     Explore     │
╰─────────────────╯
```

Right:

```
[ EXPLORE ↗ ]
────────────────
```

or

```
01 / EXPLORE
```

or

```
→ VIEW PROJECT
```

Specification:

- Small uppercase type, 10px to 12px, letter-spacing 0.12em
- Minimal padding: `--space-2` vertical, `--space-3` horizontal, or none at all for text-only controls
- Hard edges, 1px borders in `--black`
- `border-radius: 0` everywhere. `1px` is the only permitted exception, used consistently or not at all.
- No fills at rest. Hover inverts to `--black` background with `--paper` text, or shifts the border to `--accent-blue`. Pick one convention and hold it.
- Focus state is a visible 1px `--accent-blue` outline offset 2px. This is required, not optional, and must never be removed with `outline: none`.

Bracket and arrow characters (`[ ]`, `↗`, `→`) are part of the vocabulary here because the aesthetic is a technical-archival one. Use them consistently across all controls or not at all. Do not append an arrow to only some links.

---

## 12. Responsive behavior

The mobile version is not a conventional stacked site. The grid itself collapses, but the system does not change.

```
Desktop   12 columns   │ │ │ │ │ │ │ │ │ │ │ │
Tablet     8 columns   │ │ │ │ │ │ │ │
Mobile     4 columns   │ │ │ │
```

Breakpoints:

```css
/* mobile first: 4 col */
.container { grid-template-columns: repeat(4, 1fr); }

@media (min-width: 768px) {
  .container { grid-template-columns: repeat(8, 1fr); }
}

@media (min-width: 1200px) {
  .container { grid-template-columns: repeat(12, 1fr); }
}
```

What must survive down to 375px:

- Typography hierarchy, including poster-scale display type (the `clamp()` floor of 4rem is deliberate)
- The 1px rules
- Asymmetry: content still does not fill all four columns every time
- Negative space, reduced proportionally but not eliminated
- Tiny metadata strings
- Visual interruptions (image plates, registration rules)

What changes on touch:

- Hover-only effects (RGB split, row shift) have no resting equivalent, so they simply do not fire. Nothing depends on them for meaning.
- Tap targets reach 44px minimum height even where the visible control is smaller. Extend the hit area with padding, not with a larger visible box.

The site should still feel like the same editorial system on a phone, not a different design.

---

## 13. Page structure

Section order for the main page.

**1. Header band**
Name at left, columns 1 to 4. Technical metadata across columns 8 to 12: location, availability status, index count. Full-bleed 1px `--black` rule beneath.

**2. Hero**
Poster-scale display type across columns 1 to 9, three lines, tight leading. One Georgia italic subline in columns 8 to 12. Large empty space above and below. RGB aberration on hover of the display type. This is the signature moment of the page.

**3. Statement**
Two short paragraphs, columns 6 to 11. Columns 1 to 4 hold only a small uppercase label. No heading competing with the hero.

**4. Selected work**
An index, not a grid of cards. Rows separated by `--gray-300` rules. Each row: index number, title, one-line description, stack string, year, arrow. Numbering is legitimate here because the content genuinely is an enumerated index.

Break the index once with a full-bleed high-key grayscale image plate spanning columns 1 to 12.

**5. Research**
Two entries, label plus body across the grid. No numbering (this is not a sequence).

**6. Colophon footer**
Three columns of dense small uppercase metadata: links, one Georgia italic line, technical colophon (typeface, grid, build year). Blue registration rule above.

---

## 14. Content

Real content, no placeholder text. Copy is design content, not decoration: plain verbs, sentence case in body, no filler, no selling.

### Identity

```
Karthik Yammanur
Computer engineering, UT Dallas
AI/ML infrastructure, full-stack, applied research
Richardson, TX
karthikyam2006@gmail.com
```

Links: github.com/karthikyammanur, linkedin.com/in/karthik-yammanur, x.com/kyams26, devpost.com/karthikyam2006

### Selected work index

| # | Project | Description | Stack | Year | Note |
|---|---------|-------------|-------|------|------|
| 01 | Pondr | Adaptive learning platform with a live knowledge graph and an XGBoost retention model | React, FastAPI, MongoDB | 2026 | 1st place, HackAI |
| 02 | AutoPM | Eight LangGraph agents coordinating OKR alignment across Gmail, Jira, and Tavily | Next.js, TypeScript, Auth0 | 2025 | 2nd place, HackUTD |
| 03 | Matcha | Hackathon teammate matching, algorithmic pre-filtering cut AI processing by 95 percent | React, Flask, Gemini | 2026 | |
| 04 | NEWT | Personalized tech news summarization on a Gemini RAG pipeline | FastAPI, ChromaDB, MongoDB | 2025 | |
| 05 | EduTube | Lecture video study companion with semantic search over video | React, Fastify, TwelveLabs | 2025 | |

### Research

**Gu Lab, UT Dallas.** Multi-view pose estimation for early Parkinson's detection in mice, using the Lightning Pose model.

**ACM Research, UT Dallas.** VAE and VQGAN synthesis of rare astronomical images, benchmarked against DCGAN and StyleGAN.

Verify all of the above against the current portfolio vault before shipping. Numbers and awards must be accurate.

---

## 15. Implementation notes

- **Stack.** Next.js with Tailwind is the existing stack. Tailwind is fine, but the token system in sections 2 and 6 must be defined as CSS custom properties and mapped into the Tailwind theme, not scattered as arbitrary values. Avoid inline `text-[13.5px]` style escapes.
- **CSS specificity.** Watch for selector collisions between type-based classes (`.section`) and element-based ones (`.cta`), especially on padding and margin between sections. Section rhythm breaking is the most common failure here.
- **Fonts.** If a licensed neo-grotesque is unavailable, use Archivo via `next/font` with `display: swap` and a matched fallback metric so the tight tracking does not reflow on load. Do not ship a webfont for Georgia. It is a system face here by design.
- **No asset dependencies for texture.** Grain is generated (section 8). There is no `noise.png` in the repo.
- **Quality floor, unannounced.** Responsive to 375px, visible keyboard focus, reduced motion respected, AA contrast, semantic landmarks, real `alt` text on the image plate.
- **Verify visually.** Screenshot at 375px, 768px, and 1440px and check three things: the neutral-to-color ratio, the amount of empty space (it should look almost too empty), and whether any element has acquired a rounded corner or a shadow.

---

## 16. Keyword vocabulary

For handing to another designer or agent in compressed form.

**Layout.** 12-column grid, asymmetric grid, editorial layout, CSS Grid, strict alignment, large negative space

**Typography.** Neo-grotesque, Helvetica, oversized type, tight tracking, compressed leading, italic serif contrast

**Color.** Monochrome, off-white, neutral grayscale, cobalt blue accent, cyan/red spectral artifacts

**Visual effects.** Grayscale, high contrast, high-key exposure, film grain, xerographic noise, scan texture, RGB channel separation, chromatic aberration

**UI.** Sharp corners, 1px rules, minimal controls, technical metadata, uppercase labels, no glassmorphism, no soft shadows

**Motion.** Linear easing, micro-interactions, 1 to 2px displacement, RGB split on hover, subtle image distortion

**Overall.** Swiss editorial, analog-digital, print-to-web, experimental editorial, refined brutalism, Y2K art direction, archival interface

---

## 17. Rejection checklist

Reject the build and revise if any of the following are true.

- [ ] Any element has a border-radius above 1px
- [ ] Any element has a box-shadow
- [ ] Content is chopped into repeated bordered cards
- [ ] A blue or colored element fills more than a small area
- [ ] Cyan or red appears in a screenshot with no hover active
- [ ] Every section is centered
- [ ] Every section fills all 12 columns
- [ ] The grain is visible as grain at a glance
- [ ] Chromatic aberration appears on more than one element per band
- [ ] Hover states scale, bounce, or lift with a shadow
- [ ] Body copy exceeds 80 characters per line
- [ ] The mobile view is a plain single-column stack with no asymmetry
- [ ] An uppercase eyebrow label sits above a heading that says the same thing
- [ ] Numbered markers appear on content that is not actually a sequence
- [ ] Any placeholder or lorem text remains
- [ ] Focus outlines have been removed
- [ ] The page could be dropped onto any other portfolio unchanged
