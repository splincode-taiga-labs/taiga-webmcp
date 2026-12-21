# From Angular source to browser evidence

Use the repository's existing **Table tools**, **MultiSelect** and **Signal Forms** pages as a small reference application. They demonstrate optional tools over the same state as the Taiga UI controls. The employee draft is in memory only. There is no backend, real account, or release step in this workflow.

## 1. Find the app and confirm the installed APIs

From a clean checkout, install the pinned dependencies and collect the versions in use:

```bash
npm ci
npm ls --depth=0 @angular/core @angular/forms @angular/router @taiga-ui/core @taiga-ui/addon-table @playwright/test
npm ls @taiga-ui-labs/webmcp
```

The workspace resolves the WebMCP library from source, not a released npm tarball. For a consumer app, inspect that app's resolution and its installed package declarations; check selector, entry point and version rather than assuming the demo's imports are portable. [Package verification](compatibility.md) explains the separate packed-consumer gates.

With the [Taiga standalone CLI](https://github.com/splincode-taiga-labs/taiga-ui-jetbrains-plugin#readme) installed, run the following from the repository root. Or use the equivalent read-only tooling in an installed WebStorm plugin scoped to this same app.

```bash
taiga --version
taiga --offline --project apps/demo doctor
taiga --offline --project apps/demo api TuiTable
taiga --offline --project apps/demo validate
```

Taiga CLI 0.15.0 detects `@taiga-ui/core` 5.28.0 and finds the bundled Table documentation. Its standalone `validate` reports **incomplete** (exit 4) and skips checks that require IDE context, including Angular PSI. Inspect the reported coverage rather than treating an empty findings list as a clean IDE run. Bundled documentation is not proof of an installed export: inspect the declarations and compile the app.

## 2. Follow the shared state and scope

| Reference    | Source                                                                                                                               | What to verify                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Table tools  | [Registration](../apps/demo/src/app/app.config.ts), [table UI](../apps/demo/src/app/table-tools.page.ts)                             | Native calls change visible rows; UI changes appear in the allowed snapshot.      |
| MultiSelect  | [Route registration](../apps/demo/src/app/app.config.ts), [control and selected IDs](../apps/demo/src/app/multi-select.component.ts) | Invalid choices leave state unchanged; route tools disappear and remount cleanly. |
| Signal Forms | [Draft form](../apps/demo/src/app/signal-forms.page.ts)                                                                              | A rejected submission doesn't overwrite the saved draft; the same UI still works. |

Use [the authorization guide](security.md) when adapting these examples to real data or writes. Keep the optional browser tools separate from IDE source-editing tools. Connecting one does not authorize actions in the other.

## 3. Compile, then test the native browser path

```bash
npm run build:demo
npx playwright install chromium
npm run test:e2e -- webmcp.pw.ts lifecycle.pw.ts no-webmcp.pw.ts
```

The [Playwright configuration](../playwright.config.ts) serves the built application. The specs use native discovery and invocation, assert actual visible state and cover route cleanup, rejection and the disabled-browser path. In a separate app you can use the [Taiga UI Playwright catalog](https://splincode-taiga-labs.github.io/taiga-ui-playwright/) to choose an installed locator-first harness, then use native Playwright assertions for resulting state. Do not infer the browser methods from a package name: verify the [installed WebMCP API](https://playwright.dev/docs/api/class-webmcp) and discover the target tool's schema before calling it.

For interactive browser work with [Playwright MCP](https://playwright.dev/docs/getting-started-mcp) or a Playwright CLI, check the installed client's tool inventory or help. Use a native WebMCP discovery/invocation capability only if that client exposes one. A DOM snapshot or ordinary browser click is not evidence that a semantic tool is registered. If the client lacks that capability, use the test runner above; do not install a second MCP server just for the demo.

For a reproducible negative control, temporarily change the declared `paginateDemoEmployees` tool name on your local checkout without changing the table. The app still compiles, but native discovery/invocation must fail. Restore the source and verify the same test passes. Never commit the mutation.

## Scope of evidence

| Layer                   | Reference baseline                                                        | What it does not prove                                                  |
| ----------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Source API lookup       | Standalone Taiga CLI 0.15.0, offline, scoped to `apps/demo`               | Installed WebStorm PSI or connected-agent behavior                      |
| Demo build and runtime  | Angular 22.2.3, Taiga UI 5.28.0, Playwright 1.64.1, Chromium 156.0.8078.4 | Firefox, WebKit, or equivalence for every package combination           |
| Package boundary        | [Packed-consumer build and runtime checks](compatibility.md)              | A published, bidirectional harness consumer (tracked separately in #17) |
| Installed IDE and agent | Not verified by this repository's CI                                      | Requires an actual WebStorm and coding-agent run                        |

For a connected acceptance run, capture the plugin and WebStorm build, model/client version, selected app, read-only tool used to resolve the installed API, compile and browser test results, and any skipped checks. Record the browser version from the actual run. Keep this evidence separate from deterministic CI; an AI agent need not run for the tests above to pass.
