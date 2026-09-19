# Vercel Web Analytics

Requested integration: the official `@vercel/analytics/astro` component in the
shared `Base` layout. It covers every public route, including server-rendered
contact, without a framework island. It renders only in production builds and
has debug logging disabled. Development pages do not record analytics.

This is the approved fifth client feature. It records page views, with no custom
events or contact-field instrumentation. No analytics API key belongs in browser
code or environment variables. Vercel hosts the deferred collection script on
the site's own origin. The default path is `/_vercel/insights/script.js`; Vercel
can supply a generated intake path at deployment. The official SDK handles that
configuration and queues one pageview per document.

Enable Web Analytics on the existing `portfolio-v2` project, then deploy the
integration. The Vercel CLI requires a human to confirm its usage limits:

```powershell
pnpm dlx vercel@59.23.2 project web-analytics enable portfolio-v2 --scope karthik-yammanurs-projects
```

The existing JavaScript budget counts the bundled SDK. The additional collection
script is served by Vercel at runtime, so its transfer size must also be checked
on the deployment; it is not a file in `dist`. Budget thresholds are unchanged.
Browser tests intercept only the collection script, exercising the actual SDK
without generating test visits. They verify static and dynamic route grouping,
single pageview dispatch, and usable navigation when the tracker is blocked.

References: [Vercel setup](https://vercel.com/docs/analytics/quickstart) and
[Astro integration](https://docs.astro.build/en/guides/integrations-guide/vercel/#webanalytics).
