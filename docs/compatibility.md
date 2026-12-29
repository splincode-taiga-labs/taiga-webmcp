# Compatibility and release policy

## Angular

The next package release requires Angular `^22.2.0`. Angular 22.0 exposed the injector-lifetime cancellation signal, but did not combine it with the browser client's cancellation signal. Angular 22.2 supports the combined signal and native tool annotations. The helpers rely on those semantics and do not implement a replacement browser protocol.

- Minimum supported Angular: 22.2.0.
- Locked demo Angular: 22.2.3.
- Locked demo TypeScript: 6.0.3.
- Angular 20, 21, 22.0 and 22.1 are outside the new peer range. Angular 23 and later are not yet claimed compatible.

The experimental APIs can change in minor releases. CI checks the minimum and the exact Angular version from the lockfile, not every possible version in the peer range. Upgrade Angular through a dependency PR and require the complete CI suite to pass before merging.

## Package verification

CI and npm publishing both pack the library and install it into two separate temporary consumers with strict peer dependency resolution:

- `bash scripts/check-package.sh minimum`: derives the exact minimum Angular version from the package peer range.
- `bash scripts/check-package.sh locked`: uses the exact Angular version from the workspace lockfile.

Each consumer installs matching core, compiler and compiler-cli, compiles a minimal Angular application using the native registration API, and executes the packaged helpers. The consumer verifies runtime results, invalid input, asynchronous callbacks and cancellation. The checks do not claim real browser WebMCP coverage at the minimum Angular version.

## Browser and Taiga UI coverage

The browser E2E suite runs the production demo built using the locked dependencies (Taiga UI 5.28.0 and Playwright 1.64.1 at the time of this change). The library does not import Taiga UI and has no Taiga UI peer dependency; this is not a promise of compatibility with every Taiga UI version.

CI records the installed package versions and actual Chromium version in the workflow summary. Tests cover native WebMCP in Chromium with the experimental feature enabled, and manual table, MultiSelect and Signal Forms use with it disabled. Other browsers and polyfills are not certified by these tests.

The demo reports browser API capability at startup through an accessible status. An available API does not guarantee every tool is registered, usable, or authorized. No production library code enables browser features. The Angular integration checks for the native API and ordinary UI behavior must remain independent of it.

## Release gates

Since 0.2.0, direct consumers should await `execute()`, mutation and read callbacks can receive a cancellation signal, and the minimum Angular version is 22.2.0. Before publishing, verify both packed-consumer gates and the complete locked-demo browser suite on the release commit.

The [published consumer](../examples/published-consumer/README.md) records its independent npm package and browser matrix. [Browser compatibility smoke checks](browser-smoke.md) separately cover native Firefox and UI-only WebKit.

References:

- [Angular 22.0 registration implementation](https://github.com/angular/angular/blob/v22.0.0/packages/core/src/webmcp/declare_tool.ts)
- [Angular 22.2 registration implementation](https://github.com/angular/angular/blob/v22.2.0/packages/core/src/webmcp/declare_tool.ts)
- [Angular 22.2 tool types](https://github.com/angular/angular/blob/v22.2.0/packages/core/src/webmcp/types.ts)
