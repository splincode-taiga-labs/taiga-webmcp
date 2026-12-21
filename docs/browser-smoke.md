# Browser compatibility smoke checks

The full native WebMCP contract remains gated by the Chromium suite. The [browser compatibility workflow](../.github/workflows/browser-compat.yml) runs two deliberately narrow checks against the production demo built from the lockfile:

| Browser run with Playwright 1.64.1 | Observed behavior                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------- |
| Firefox 157.0                      | With both testing preferences enabled, native discovery and invocation update visible rows. |
| WebKit 27.2                        | No native WebMCP API; ordinary filtering still updates visible rows.                        |

The checks print the actual engine versions. This is not a full Firefox contract run, Safari certification, or proof that WebKit supports native WebMCP. It tests the workspace demo, not the isolated published-package consumer. Do not enable experimental features in production code.

Run locally:

```bash
npm ci
npm run build:demo
npx playwright install --with-deps firefox webkit
npm run test:e2e -- --config playwright.compat.config.ts
```

See [Playwright's WebMCP API documentation](https://playwright.dev/docs/api/class-webmcp) for each engine's feature availability.
