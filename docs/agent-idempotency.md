# Idempotent operations through WebMCP

An agent may retry after a timeout, network failure or a new visit. The same logical write must carry the same `request_id`. A new intent needs a new key. WebMCP and the browser do not guarantee exactly-once execution.

The [fixture tool](../tests/fixtures/webmcp-lifecycle/agent-idempotency.ts) uses Angular's native descriptor API. It forwards the message and request ID on every call; it does not cache, retry or suppress requests locally. The API returns the original booking ID on an identical retry and a conflict if a key is reused with changed arguments.

## Application responsibilities

- Derive the authenticated principal on the server and authorize every attempt, including a replay.
- Scope the key to the principal and operation. Compare normalized operation parameters, not merely the key.
- Atomically reserve the key before executing and persist the outcome with the business mutation. Use durable storage and a transaction or equivalent recovery protocol.
- Coordinate concurrent attempts; do not allow a timeout or canceled browser response to trigger duplicate writes. Define retention, retryable failures and ambiguous outcomes explicitly.
- Require actual approval for consequential writes. A request ID is not a permission or proof of consent.

## Run the reference scenario

```bash
npm ci
npm run build:demo
npx playwright install chromium
npm run test:e2e -- agent-idempotency.pw.ts --headed
```

The example is intentionally isolated in the local lifecycle fixture. The Playwright runner simulates a server with per-test reservation state, a controlled pending operation and a commit counter. Two independent browser pages send concurrent requests, then retry after reload and attempt a conflicting payload. The fixture also distinguishes two simulated authenticated principals. It is not a production persistence, authentication or transaction implementation. For a live demo with the simulated API active, run the spec with `--debug`.

Reference: [OpenAI's WebMCP collaboration scenario](https://developers.openai.com/blog/webmcp-with-dots).
