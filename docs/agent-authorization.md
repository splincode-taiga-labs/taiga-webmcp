# Authorize agent conversations on every call

An opaque conversation ID identifies a stored request; it never grants access. The site's API must authenticate the caller and authorize both the conversation and the requested business operation every time. Registration, JSON Schema and the native consequential hint do not provide authorization.

The [fixture tool](../tests/fixtures/webmcp-lifecycle/agent-authorization.ts) sends only a message and conversation ID. The server simulation checks the authenticated principal, conversation access, revocation and the current offer. The human-facing form displays the exact fee and offer version for approval; the message tool has no agent-supplied confirmation field.

If the terms change, require a new confirmation. At execution time compare the approved terms to the live terms and check access again. In production, enforce the checks atomically with the mutation, bind approval to the authenticated user and exact operation, use real user-presence/consent controls and CSRF protection as appropriate. Never treat a client request to an approval endpoint as proof of consent. Do not expose a foreign conversation's existence, contents or quote through error details.

## Run the reference scenario

```bash
npm ci
npm run build:demo
npx playwright install chromium
npm run test:e2e -- agent-authorization.pw.ts --headed
```

The example is intentionally isolated in the local lifecycle fixture. Playwright simulates the server and current identity outside the browser page, with no production authentication or storage. The native browser calls prove denial for foreign and missing conversation IDs, rejection of stale approval, access revocation even after approval, and reauthorization after reload. The UI click demonstrates the approval interaction only; this does not prove a real identity or human-presence scheme. Use `--debug` to interact with the fixture while the API simulation is active.

Reference: [OpenAI's WebMCP collaboration scenario](https://developers.openai.com/blog/webmcp-with-dots).
