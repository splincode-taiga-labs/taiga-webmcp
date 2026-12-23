# Published-package behavior contract

Run this standalone Angular application and its browser suite from this directory:

```sh
npm ci --strict-peer-deps
npm run build
npx playwright install --only-shell chromium
npm test
```

For manual exploration, run `npm run serve` and open <http://127.0.0.1:4174/teams>.
Registering the sample tools does not enable experimental capabilities in the browser;
only the native test project launches Chromium with `--enable-features=WebMCP`.
The UI-only test project explicitly disables the feature and verifies that tool
discovery fails while the accessible input and package harness still work. For a
compatible local Chromium binary, set `WEBMCP_CHROMIUM_PATH`; CI uses Playwright's
bundled revision.

| Dependency                            | Pinned       |
| ------------------------------------- | ------------ |
| Angular                               | 22.2.3       |
| Taiga UI                              | 5.36.0       |
| Published `@taiga-ui-labs/webmcp`     | 0.2.0        |
| Published `@taiga-ui-labs/playwright` | 1.4.0        |
| Playwright Test                       | 1.64.1       |
| Playwright Chromium headless shell    | 156.0.8078.4 |

This example installs both Labs packages from npm and does not inherit the root
workspace's source aliases, depend on the documentation app, or change either
library's dependencies. On each run, CI reports the installed versions and Chromium
build; a failure retains traces.

The first slice tests reversible selection of fictional teams. It uses
`page.webmcp.tools()` and `page.webmcp.callTool()` directly. A tool call updates
real Taiga UI chips; selecting the same options through the published locator-first
harness from an equivalent empty state produces the same authorized snapshot.
Rejected mixed selections (missing, disabled, or newly unavailable teams) leave
the UI and snapshot unchanged. Navigating away unregisters both route-scoped
tools; remounting starts with fresh state. A second mounted picker demonstrates
that the published harness follows its own popup and cannot change the primary
route tool's snapshot. The separate `/draft` example uses Angular's native
Signal Forms tool and shows that both a manual and a native rejected submission
leave the previously accepted draft intact. The `/records` example uses
the published table and pagination harnesses to compare filter, sort, and page
changes with the tool snapshot, including rejection of a page made stale by a
manual filter. It also checks native and manual page-size changes (2 and 4 rows),
including the preserved first visible record after a manual resize and rejection
of unsupported sizes or page/size pairs without changing the table. No backend,
account, model, credentials, or AI agent is involved.

Scope: this matrix covers these MultiSelect, Signal Forms, and table slices on Chromium only.
It does not claim support for Firefox, WebKit, other Taiga UI or Angular versions, or all
controls. The main repository's packed-library checks and demo tests remain independent.
