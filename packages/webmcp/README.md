# Taiga WebMCP

Experimental, opt-in Angular 22 WebMCP helpers for Taiga UI applications.

```bash
npm install @taiga-ui-labs/webmcp
```

Use semantic tools for filtering, sorting, selection, pagination, and read-only state snapshots. The host application owns its state, authorization rules, and tool names.

## Quick start

Register a tool in the application providers and bind your existing UI to the same signal:

```ts
import {
    type ApplicationConfig,
    provideExperimentalWebMcpTools,
    signal,
} from '@angular/core';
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

This package requires Angular 22.2 or newer within major 22 (`^22.2.0`). Taiga UI is optional: the helpers do not import UI components. Native tool discovery requires a browser with WebMCP support.

- [Live demo and API](https://splincode-taiga-labs.github.io/taiga-webmcp/)
- [Source and usage examples](https://github.com/splincode-taiga-labs/taiga-webmcp)
- [Compatibility and release policy](https://github.com/splincode-taiga-labs/taiga-webmcp/blob/main/docs/compatibility.md)

Angular and browser WebMCP APIs are experimental. Tool registration, input schemas and annotations are not authorization mechanisms. Read tools advertise read-only behavior; mutation helpers advertise state-changing behavior. Read snapshots and selection labels may contain untrusted data. Project only authorized fields, check permissions at execution time and authorize every server request. For consequential operations require real user confirmation in the application. See the [security guide](https://github.com/splincode-taiga-labs/taiga-webmcp/blob/main/docs/security.md).

Helpers reject malformed input objects and unexpected properties before accessing application state. Validation failures do not invoke mutation callbacks. Read tools accept an empty object or a direct call without arguments. Mutation callbacks may return a promise; success is reported only after it resolves. The library does not roll back application side effects.

Direct callers should use `await tool.execute(args)` for both synchronous and asynchronous callbacks. Existing synchronous callbacks still return their result synchronously at runtime; the TypeScript return type now also permits a promise. Read callbacks may resolve a snapshot asynchronously. Selection options and pagination totals must remain synchronous. Callback failures produce a generic error result without exposing exception messages. Angular's `inject()` must run before the first `await`; capture dependencies synchronously. Angular passes a per-invocation `WebMcpClient.signal` to each tool; in Angular 22.2.3 it also aborts when the associated injector is destroyed. Mutation callbacks receive the signal as an optional second argument, and read callbacks as an optional first argument. Direct callers may supply `{signal}` as the second argument to `execute`; without a client the callback receives `undefined`. Already-aborted calls do not access application state. If cancellation occurs during an asynchronous callback, the helper returns a cancellation error without waiting for the callback to settle. Late errors are handled and late snapshots are not serialized. Callbacks must cooperate with cancellation (for example pass the signal to `fetch` or check `signal?.throwIfAborted()` before committing state). Cancellation does not forcibly interrupt a promise, roll back effects, or serialize concurrent calls; application code owns ordering, resource cleanup and authorization.

Register descriptors in application or route providers. For route-scoped tools use Angular's `withAutoCleanupInjectors()` and an appropriate route reuse strategy. Tool names must be unique among simultaneously registered tools, including Signal Forms. Do not register the same name in multiple mounted components or overlapping injectors. Angular owns registration and cleanup; the helpers do not cancel operations already in progress.

The optional `tuiWebMcpAgentMessageTool` relays a message and optional opaque conversation ID to an application callback. See the [resumable agent example](https://github.com/splincode-taiga-labs/taiga-webmcp/blob/main/docs/stateful-agent.md). It neither stores conversations nor grants access.

Licensed under Apache-2.0. This is a community project, not an official Taiga UI release.
