# Contact implementation and verification

The contact work remains in `portfolio-v2/portfolio-v2` on `main`, where Claude's
progress transcript shows it editing and testing. The separate `pv2-contact`
worktree had no unique commits, edits, untracked files, or ignored files. It and
its redundant `contact` branch were removed at the user's request. No work was
transferred between trees.

## Behavior

`/contact` renders per request with `Cache-Control: private, no-store`, issuing a
fresh HMAC-signed timing token. `/api/contact` validates and sends through the
provider-neutral mail seam in `src/lib/contact-mail.ts`.
The other production pages remain static. The form supports native POST without
JavaScript; redirects select authored result panels using a fragment. Submitted
values never enter those panels or redirect URLs.

Enhanced submissions lazy-load Turnstile on field focus, render it explicitly,
and reset its single-use token after an attempt. Duplicate in-flight submissions
are disabled. Invalid fields receive associated error text and focus. Success
retires the controls and provides a link to a fresh form. Reserved space keeps
asynchronous results and the widget from shifting the page.

Gmail SMTP receives a `text` payload with no `html` property. The confirmation
says the service accepted the message for delivery; it does not claim inbox arrival.
The agent connection block remains a labelled source comment with nothing visible.

## Decisions and limits

- The approved plan specified request-time rendering. Claude later reverted it
  while debugging preview, which left the form with a build-time token that
  expired for everyone. Request-time rendering is restored, with the built
  handler exercised by preview and Lighthouse. An isolated rendered snapshot
  keeps the contact page inside the content, serif, and JavaScript budget gates.
- Form styling is not specified in the design documents. It uses existing
  primitives, tokens, bottom rules, neutral error text, and visible focus rings.
  No tokens or new primitives were added.
- The approved in-memory limiter permits five attempts per connection per ten
  minutes, per server instance. It resets on cold starts and is not durable.
- A working no-JavaScript path cannot require a JavaScript challenge. Native
  submissions therefore use signed timing, honeypot, rate limiting, and server
  validation. Bots can choose that same path; the enhancement marker is not
  evidence of browser capabilities. Enhanced submissions require Turnstile and
  fail closed when verification is unavailable or unconfigured.
- Third-party Turnstile bytes are outside the repository's first-party JavaScript
  budget. They load only after interaction. Cloudflare documents a 65px widget
  height and single-use tokens; the slot reserves an existing larger spacing
  token. See [widget configuration](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/widget-configurations/)
  and [token validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).

## Changes by file

| File | Result |
| --- | --- |
| `src/pages/contact.astro` | Contact bands, links, fresh request rendering, reserved agent slot. |
| `src/components/ArchiveLightbox.astro` | Explicit picture width preserves pre-load geometry, fixing an intermittent existing alignment failure. |
| `src/components/ContactForm.astro` | Native form, accessible states, lazy widget, retry handling, vanilla enhancement. |
| `src/pages/api/contact.ts` | Bounded POST parsing, origin check, spam checks, validation, plain-text send and stable responses. |
| `src/lib/contact.ts` | Shared schema, signed timing, hashed-IP limiter, Turnstile verifier, mail construction. |
| `src/lib/contact-mail.ts` | Single transport seam and its Gmail SMTP implementation. |
| `content/site.json` | Contact labels, states and actionable errors. |
| `src/lib/site.ts` | Strict schema for the contact copy. |
| `.env.example` | Runtime configuration names and local setup notes; no credentials. |
| `.vercelignore` | Excludes local environment credentials and Vercel metadata from deployment uploads. |
| `package.json` | Nodemailer, runtime-aware preview, local env loading, snapshot gate and contact screenshots. |
| `pnpm-lock.yaml` | Approved Nodemailer dependency lock entries; Resend removed. |
| `scripts/built-server.ts` | Loads the actual Vercel build handler. |
| `scripts/preview.ts` | Serves built static pages and runtime routes locally, negotiates gzip, and isolates shell output. |
| `scripts/render-contact.ts` | Non-deployed contact HTML evidence after each build. |
| `scripts/budget.ts` | Hybrid output resolution, rendered contact coverage, enforced form budget. |
| `astro.shell.config.mjs` | Prerenders isolated fixtures using the route hook without moving source files. |
| `playwright.config.ts` | Isolated provider mocks and fake credentials for built-endpoint tests. |
| `playwright.shell.config.ts` | Serves isolated static shell output. |
| `lighthouserc.json` | Audits runtime `/contact` alongside existing routes. |
| `tests/contact-content.test.ts` | Copy strictness and error-code coverage. |
| `tests/contact-endpoint.test.ts` | Shared validation and spam-rule tests. |
| `tests/contact-handler.test.ts` | Actual handler delivery, rejections, missing configuration and inert markup. |
| `tests/contact-mail.test.ts` | Gmail SMTP settings, missing configuration, failure handling and plain-text delivery. |
| `tests/contact-provider.ts` | Test-only mail capture and single-use Turnstile transport. Never imported by application code. |
| `tests/e2e/archive.spec.ts` | Additional unavailable-image regression test; original alignment and real-image decode assertions retained. |
| `tests/e2e/contact.spec.ts` | Browser flows, native submission, fresh tokens, axe, CLS and screenshots. |
| `tests/e2e-shell/shell.spec.ts` | Fixture script parity plus shared-script presence on the real contact page. |
| `tests/work-content.test.ts` | Publication gate includes hybrid output and rendered contact. |
| `docs/reference/contact/` | Initial, error and success screenshots plus verbatim spam responses. |

## Live configuration

Set these in ignored `.env.local` for local testing, and in Vercel's environment
for production:

```
GMAIL_USER
GMAIL_APP_PASSWORD
CONTACT_TO
CONTACT_FORM_SECRET
PUBLIC_TURNSTILE_SITE_KEY
TURNSTILE_SECRET_KEY
```

`GMAIL_APP_PASSWORD` is Google's generated app password, never the account
password. Gmail sends as `GMAIL_USER`; `CONTACT_FORM_SECRET` must be a long random
secret. `pnpm dev` and `pnpm preview` load the local file; automated tests supply
fake credentials and mock provider transport independently.

The required variable names are present in ignored `.env.local`; their values are
never copied into source or build output. Mock delivery proves the application
flow, while preview acceptance proves Gmail SMTP from the serverless environment.

## Deployed preview acceptance

The protected Vercel preview for commit `1d27b6e` was exercised through Vercel's
authenticated request path at
`https://portfolio-v2-iaq3wa1ru-karthik-yammanurs-projects.vercel.app`.

- Honeypot: HTTP 400 with `{"ok":false,"error":"rejected"}`.
- Invalid signed timing token: HTTP 400 with `{"ok":false,"error":"rejected"}`.
- Invalid Turnstile token after a valid timing token: HTTP 400 with
  `{"ok":false,"error":"challenge"}`.
- Native form delivery: HTTP 303 to `/contact#contact-sent` in 1.113743 seconds.
- Gmail delivered `Contact form: Vercel SMTP acceptance 20260908-183154` from
  the authenticated account. The received message was plain text and displayed
  `<script>alert("inert")</script>` literally.

The configured credential values matched zero tracked files and zero files in
the local built output. GitHub Actions passed both the full verification job and
the Lighthouse job for the deployed commit.

## Spam evidence

The built endpoint returned HTTP 400 for each independent attempt:

```
honeypot:  {"ok":false,"error":"rejected"}
timing:    {"ok":false,"error":"too_fast"}
Turnstile: {"ok":false,"error":"challenge"}
```

The mail transport was mocked for these checks. The raw responses and their
test environment are recorded in [spam-evidence.json](spam-evidence.json).

## Screenshot index

| Width | Register | Initial | Error | Success |
| --- | --- | --- | --- | --- |
| 375px | Paper | [View](contact-mobile-light.png) | [View](contact-mobile-light-error.png) | [View](contact-mobile-light-success.png) |
| 375px | Plate | [View](contact-mobile-dark.png) | [View](contact-mobile-dark-error.png) | [View](contact-mobile-dark-success.png) |
| 768px | Paper | [View](contact-tablet-light.png) | [View](contact-tablet-light-error.png) | [View](contact-tablet-light-success.png) |
| 768px | Plate | [View](contact-tablet-dark.png) | [View](contact-tablet-dark-error.png) | [View](contact-tablet-dark-success.png) |
| 1440px | Paper | [View](contact-desktop-light.png) | [View](contact-desktop-light-error.png) | [View](contact-desktop-light-success.png) |
| 1440px | Plate | [View](contact-desktop-dark.png) | [View](contact-desktop-dark-error.png) | [View](contact-desktop-dark-success.png) |

## Completed verification

- `pnpm verify`: exit 0 with `SHELL_PORT=4334` and `PREVIEW_PORT=4331`, avoiding
  other worktrees and test processes on default ports. Lint and type checking passed with no errors. There were
  287 passing unit tests, 136 passing browser tests, two existing archive skips,
  and 18 passing shell tests.
- The contact suite covers all three widths and both registers. Axe reports no
  violations, and the observed contact CLS is exactly zero for initial load,
  validation, retry and success.
- First-party gzip measurements: form 1.00 KB / 2 KB; contact page 1.52 KB / 15 KB;
  unique site total 1.92 KB / 40 KB. Deferred third-party widget code is excluded
  from these repository measurements.
- `git diff --check` passed. The ignored `.env.local` file and private vault are
  untracked; no configured secret value was found in changed or untracked files.
- The full verification log is retained locally at `.astro/contact-verify.log`.

The first sandboxed browser run could not download public Cloudinary images.
The successful run used network access and real image transfers; image checks
and axe rules were not suppressed.

The preview now negotiates gzip for textual responses, matching the platform's
[automatic CDN compression](https://vercel.com/docs/how-vercel-cdn-works).
The initial uncompressed preview exceeded the LCP limits; no audit threshold was
relaxed. A browser test verifies that gzip and identity responses have identical
content apart from each request's fresh timing token.

`pnpm shots` exited 0: 91 production checks and 31 styleguide checks passed,
with the existing width-specific stress-test skips retained. Its local log is
`.astro/contact-shots.log`.


`pnpm lh` exited 0 across all eighteen runs (six routes, three mobile runs each).
Every run scored 100 performance and 100 accessibility, with zero CLS and no
failed image requests. Contact LCP ranged from 1055.14 to
1055.85 ms; its TBT was zero. The highest LCP across
all routes was 1134.10 ms, below the 1200 ms limit.
See [all measurements](lighthouse-metrics.json). Full local Lighthouse reports
remain in `.lighthouseci/reports/`; the log is `.astro/contact-lighthouse.log`.

The live inbox, received-message rendering, serverless SMTP, and real Turnstile
rejection checks are complete.
