# Taiga WebMCP

Experimental, opt-in Angular 22 WebMCP helpers for Taiga UI applications.

```bash
npm install @taiga-ui-labs/webmcp
```

Use semantic tools for filtering, sorting, selection, pagination, and read-only state snapshots. The host application owns its state, authorization rules, and tool names.

## Quick start

Register a tool in the application providers and bind your existing UI to the same signal:

```ts
import {type ApplicationConfig, provideExperimentalWebMcpTools, signal} from '@angular/core';
import {tuiWebMcpFilterTool} from '@taiga-ui-labs/webmcp';

export const query = signal('');

export const appConfig: ApplicationConfig = {
  providers: [
    provideExperimentalWebMcpTools([
      tuiWebMcpFilterTool({
        name: 'filterEmployees',
        description: 'Filter employees by name.',
        setQuery: (value) => query.set(value),
      }),
    ]),
  ],
};
```

This package requires Angular 22. Taiga UI is optional: the helpers do not import UI components. Native tool discovery requires a browser with WebMCP support.

- [Live demo and API](https://splincode-taiga-labs.github.io/taiga-webmcp/)
- [Source, usage examples, and compatibility](https://github.com/splincode-taiga-labs/taiga-webmcp)

Angular and browser WebMCP APIs are experimental. Tool registration is not an authorization mechanism.

Helpers reject malformed input objects and unexpected properties before accessing application state. Validation failures do not invoke mutation callbacks. Read tools accept an empty object or a direct call without arguments. Mutation callbacks may return a promise; success is reported only after it resolves. The library does not roll back application side effects.

Direct callers should use `await tool.execute(args)` for both synchronous and asynchronous callbacks. Existing synchronous callbacks still return their result synchronously at runtime; the TypeScript return type now also permits a promise. Read callbacks may resolve a snapshot asynchronously. Selection options and pagination totals must remain synchronous. Callback failures produce a generic error result without exposing exception messages. Angular's `inject()` must run before the first `await`; capture dependencies synchronously. The helpers do not serialize concurrent operations, cancel in-flight callbacks, or roll back application side effects.

Register descriptors in application or route providers. For route-scoped tools use Angular's `withAutoCleanupInjectors()` and an appropriate route reuse strategy. Tool names must be unique among simultaneously registered tools, including Signal Forms. Do not register the same name in multiple mounted components or overlapping injectors. Angular owns registration and cleanup; the helpers do not cancel operations already in progress.

Licensed under Apache-2.0. This is a community project, not an official Taiga UI release.
