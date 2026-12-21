# Native WebMCP lifecycle fixture

`npm run test:e2e` builds this minimal Angular application into a separate test-only output directory. The Playwright web server exposes it only with `--fixtures`. The shipped documentation build and GitHub Pages do not include it.

The fixture uses the same native Angular router cleanup and component-injector registration APIs a consumer would use. An explicit promise gate pauses a real browser tool invocation across route teardown. A second test mounts two instances with different tool names and verifies that unmounting one unregisters its tool without changing the other's state.

The fixture only writes local in-memory state. It does not enable browser features, install a polyfill, or expose a test tool in the shipped demo.
