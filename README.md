# Taiga WebMCP

Experimental **@taiga-ui-labs/webmcp** helpers for applications built with Angular 22 and Taiga UI. This is a community project under [splincode-taiga-labs](https://github.com/splincode-taiga-labs), not an official Taiga UI release.

## Why

Expose **semantic operations** to browser AI agents, not low-level UI interactions. The application owns its state, authorization rules, and tool names. This addon provides small, opt-in helpers. Angular itself registers WebMCP tools and controls their lifetime.

## Development

Requires Node.js 24.15.0+ (or a compatible Angular 22 Node version).

```bash
npm install
npm run format:check
npm run lint
npm test
npm run build:lib
bash scripts/check-package.sh
npm run build:demo
npx playwright install chromium
npm run test:e2e
npm start
```

Open http://localhost:4200/#/webmcp to see the **@taiga-ui/addon-doc** demo. Use the sidebar to open independent **Table tools** (`#/table-tools`), **MultiSelect** (`#/multi-select`) and **Signal Forms** (`#/signal-forms`) examples. The WebMCP page tabs have navigable deep links (`#/webmcp/API`, `#/webmcp/Setup`), including browser history support. The playground simulates direct tool invocations, so you can try it without an AI agent. With native WebMCP support (or a polyfill), browser agents can discover the same registered tools.

`npm run build:demo` builds the documentation site for static hosting. The demo copies SVG icons from the `@taiga-ui/icons` package into `assets/taiga-ui/icons` and ships its own local logo; both work when hosted under the GitHub Pages repository subpath without relying on an external CDN.

## Agent workflow

The [Taiga WebMCP Agent Skill](skills/taiga-webmcp/SKILL.md) shows how to verify installed APIs, scope tools, and test the real browser path. Install it with an Agent Skills-compatible client, or run:

```bash
npx skills add splincode-taiga-labs/taiga-webmcp --skill taiga-webmcp
```

The skill does not install a runtime dependency. Follow the [WebStorm-to-browser guide](docs/agent-workflow.md) to reproduce the reference checks on the demo.

## Formatting

This repository uses Prettier 3.9.10 for TypeScript, Angular templates, JSON, CSS, Markdown, and GitHub Actions YAML. Run `npm run format` to format supported files and `npm run format:check` to verify them. CI enforces the formatting check. ESLint applies Angular rules and type-aware TypeScript rules with TypeScript's project service, independently of Prettier. Run `npm run lint` to check code and `npm run lint:fix` for safe automatic fixes. Type-aware rules check promise handling and unsafe uses of types without adding another compilation step.

## API

- `tuiWebMcpFilterTool({name, description, setQuery, maxLength?})`: validates a string and updates a controlled filter.
- `tuiWebMcpSelectionTool({name, description, options, select, maxIdLength?})`: checks the selected stable ID against the latest allowed options.
- `tuiWebMcpMultiSelectionTool({name, description, options, select, maxSelection?, maxIdLength?})`: atomically replaces several selected stable IDs, checking a fresh allowlist, uniqueness, and an optional limit (100 by default). Pass `ids: []` to clear.
- `tuiWebMcpReadTool({name, description, read, maxBytes?})`: serializes an explicit, read-only snapshot. An optional positive UTF-8 byte limit rejects oversized JSON without returning partial data. For large datasets, return a projection or a page from `read`; the limit is checked after serialization.
- `tuiWebMcpSortTool({name, description, columns, setSort})`: sorts using approved column names and `asc`/`desc` directions.
- `tuiWebMcpPaginationTool({name, description, pageSizes, getTotal, setPagination})`: validates zero-based page indices and allowed sizes against the current item count.
- `tuiWebMcpTextResult(text, isError?)`: creates a text tool response.

Both selection helpers accept an optional `maxIdLength` in Unicode code points. Overlong IDs are rejected before the host options are read; when unset, no ID length limit is applied. Direct multiselection calls use dense own indexed array values rather than custom iterators; sparse or accessor-backed entries are rejected before the host options are read.

Example:

```ts
import {inject, provideExperimentalWebMcpTools} from '@angular/core';
import {tuiWebMcpFilterTool} from '@taiga-ui-labs/webmcp';

export const providers = [
    provideExperimentalWebMcpTools([
        tuiWebMcpFilterTool({
            name: 'filterEmployees',
            description: 'Filter the employee list by name.',
            setQuery: (query) => inject(EmployeesState).query.set(query),
        }),
    ]),
];
```

The corresponding Taiga UI input binds to the same state. In real applications, locate tools at app/route injector scope. For route-level tools enable `withAutoCleanupInjectors()`.

### Registration and lifetime

The library creates descriptors only. Angular registers them and unregisters them when their associated injector is destroyed. The demo keeps table tools and table state at application scope; MultiSelect tools and their state live in the `multi-select` route's providers. Leaving that route removes its tools; re-entering creates fresh state. The router uses `withAutoCleanupInjectors()` with its default reuse strategy. Custom reuse strategies must implement the relevant cleanup hooks; retained routes can keep their injectors alive.

Use unique names across all simultaneously registered tools, including implicit Signal Forms tools. Do not register a tool with the same name in both root and route providers, sibling routes that can overlap during navigation, or multiple mounted instances of a form/component. Register shared tools once at an appropriate common scope. The library does not rename tools, maintain a global registry, or cancel operations that have already started when an injector is destroyed.

## Taiga UI MultiSelect integration

The `#/multi-select` example connects a native `tuiMultiSelect` control with `tuiWebMcpMultiSelectionTool`, using **stable IDs for agent calls** and readable labels for Taiga UI. The companion `readDemoTeamOptions` tool exposes allowed IDs to the agent without scraping the DOM. A rejected selection never partially changes UI state. Selection order is preserved, and `ids: []` clears the selection. The library does not import Taiga UI components: it operates on host-application state.

## Signal Forms integration

The demo includes a separate **Signal Forms + Taiga UI** example using `tuiInput`, `tuiSelect`, `FormField`, and `FormRoot`. Angular's experimental WebMCP integration generates `saveDemoEmployeeDraft` automatically from the form fields, validates inputs (including an allowed team list), and invokes the same submission action as the UI. No extra library helper is necessary. The demonstration saves only an in-memory draft, never contacts a server, and should not be confused with a production authorization boundary.

```ts
import {provideExperimentalWebMcpForms} from '@angular/forms/signals';

// In application providers:
provideExperimentalWebMcpForms();
```

Add `experimentalWebMcpTool` and a `submission.action` to a Signal Form. Only one instance of the opted-in form should be mounted at a time, and real write operations require server-side authorization and, when consequential, actual human confirmation.

## Taiga UI table integration

The interactive `@taiga-ui/addon-doc` playground uses actual `TuiTable` and `TuiTablePagination` from `@taiga-ui/addon-table`. Search, sorting, selection and pagination act on the **same Angular signals**, whether invoked from the UI or an AI agent. Names and page sizes are explicitly allowlisted, and pagination is bounded by the live filtered count.

A page that was valid before a filter change may no longer exist. The pagination tool checks the live count on every call and rejects an out-of-range page without applying it.

For forms, Angular Signal Forms can already expose forms directly with `provideExperimentalWebMcpForms()` and `experimentalWebMcpTool` on `form()`. Use that built-in integration rather than creating a separate tool for each input.

## Safety and compatibility

- The WebMCP browser specification and Angular WebMCP APIs are **experimental**.
- Runtime argument validation is essential even when an input schema is declared.
- Helpers reject malformed argument objects, missing required fields and extra properties before calling application callbacks. Read tools accept an empty object or a direct call without arguments. Filter limits count Unicode code points, as in JSON Schema.
- Validation failures do not call the mutation callback. Once a callback starts, the application owns its effects and errors; the library does not roll them back. Mutation callbacks may return a promise; success is reported only after it resolves.
- Tools are not an authorization mechanism. Apply server-side access control on every request.
- Read tools declare `readOnlyHint: true`; mutation helpers declare `readOnlyHint: false`. Read snapshots and selection labels may contain untrusted application data and declare `untrustedContentHint: true`. These annotations inform clients, not permissions.
- Never expose sensitive component state or data automatically.
- For consequential operations use an explicit user-confirmation flow.
- See the [security guide](docs/security.md) for projections, permission changes and confirmation.
- Angular Signal Forms already support implicit WebMCP tools; use the native Angular integration rather than duplicating form serialization.
- Publishing to the `@taiga-ui-labs` npm scope requires the corresponding npm organization permissions.

Direct callers should use `await tool.execute(args)` for both synchronous and asynchronous callbacks. Existing synchronous callbacks still return their result synchronously at runtime; the TypeScript return type now also permits a promise. Read callbacks may resolve a snapshot asynchronously. Selection options and pagination totals must remain synchronous. Callback failures produce a generic error result without exposing exception messages. Angular's `inject()` must run before the first `await`; capture dependencies synchronously. Angular passes a per-invocation `WebMcpClient.signal` to each tool; in Angular 22.2.3 it also aborts when the associated injector is destroyed. Mutation callbacks receive the signal as an optional second argument, and read callbacks as an optional first argument. Direct callers may supply `{signal}` as the second argument to `execute`; without a client the callback receives `undefined`. Already-aborted calls do not access application state. If cancellation occurs during an asynchronous callback, the helper returns a cancellation error without waiting for the callback to settle. Late errors are handled and late snapshots are not serialized. Callbacks must cooperate with cancellation (for example pass the signal to `fetch` or check `signal?.throwIfAborted()` before committing state). Cancellation does not forcibly interrupt a promise, roll back effects, or serialize concurrent calls; application code owns ordering, resource cleanup and authorization.

## Compatibility

The next release requires Angular `^22.2.0`. See the [compatibility policy](docs/compatibility.md) for the minimum and locked-version package checks, browser test scope, and upgrade guidance.

## Releases

Automatic releases run Monday–Friday from 06:00 Moscow time (with weekday retries). The candidate selection and external release clock also check the Moscow weekday at execution time, so a delayed automatic run cannot select a new candidate on Saturday or Sunday. Explicit manual releases and manual plan-only dispatches without the `daily` flag remain available on weekends.

Publish a GitHub Release from `main` using a tag such as `v0.1.0`. The [publish workflow](.github/workflows/publish.yml) uses the tag as the library version, runs unit tests, builds and checks the npm package in an isolated Angular consumer, then publishes `dist/webmcp` via npm Trusted Publishing (OIDC). Stable versions use the `latest` dist-tag; prereleases such as `v0.2.0-beta.1` use `next`.

### One-time setup

If `@taiga-ui-labs/webmcp` does not exist on npm yet, bootstrap it from a clean checkout of `main` using an authorized npm account. Publish the prerelease to `next` so that `0.1.0` remains available for the first automated release:

```bash
npm ci
npm version 0.1.0-beta.0 --workspace @taiga-ui-labs/webmcp --no-git-tag-version --ignore-scripts
npm run build:lib
bash scripts/check-package.sh
npm publish ./dist/webmcp --access public --tag next
```

The version command changes local package metadata; do not commit the temporary prerelease version.

In the [npm package settings](https://www.npmjs.com/package/@taiga-ui-labs/webmcp/access), configure a GitHub Actions trusted publisher: organization `splincode-taiga-labs`, repository `taiga-webmcp`, workflow `publish.yml`, environment `npm`. Allow direct `npm publish`.

Publish GitHub Release `v0.1.0` from `main` within two days of configuring the trusted publisher. No repository npm token is needed. Verify the npm version with `npm view @taiga-ui-labs/webmcp dist-tags`.

## References

- [Angular WebMCP](https://angular.dev/ai/webmcp)
- [Taiga UI addon-doc](https://github.com/taiga-family/taiga-ui/tree/main/projects/addon-doc)

Licensed under Apache-2.0.

## Browser WebMCP integration tests

Playwright 1.64+ runs Chromium with the experimental `--enable-features=WebMCP` flag. Alongside documentation smoke checks, the E2E suite discovers application-registered tools through `page.webmcp.tools()` and calls them through `page.webmcp.callTool()`. The tests assert that filter, sort, pagination, single selection and multi-selection update the real Taiga UI and that route-scoped tools and Signal Forms tools are removed and registered again on same-document navigation. The lifecycle suite also checks fresh route state, persistent root state and no duplicate names; the feature-disabled suite covers manual route tools.

This tests the **browser's WebMCP API** and Angular's registration lifecycle, not just direct execution of descriptor callbacks. The browser API remains experimental and may require updates as specifications evolve. Do not enable the experimental feature by default in production clients.

## Browser smoke tests

`npm run test:e2e` runs Chromium against the **production build** in `dist/demo/browser`. Playwright starts a local static server at `127.0.0.1:4173`. The tests check deep-linkable API/Setup tabs, browser history, sidebar examples, logo/icon loading, tool output overflow, and mobile layout. CI installs Chromium and retains Playwright artifacts when failures occur.

Run `npm run build:demo` before `npm run test:e2e`; these tests are not included in the unit-test command `npm test`.

See [Resumable agent messages](docs/stateful-agent.md) for a conversation-aware tool and browser example.
