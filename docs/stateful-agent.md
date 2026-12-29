# Resumable agent messages

Expose a single semantic tool that delegates to the site's own chat endpoint. The tool does not store a conversation or interpret its identifier.

```ts
const messageAgent = tuiWebMcpAgentMessageTool({
    name: 'message_agent',
    description: 'Ask about appointment availability or resume a prior request.',
    send: (input, signal) => inject(AgentApi).message(input, signal),
});
```

Register the descriptor with Angular's `provideExperimentalWebMcpTools`. The first call supplies `message`; subsequent calls also supply the opaque `conversation_id` returned by the API. The result is a JSON text object with `conversation_id` and `message`. The helper validates the input and reply, forwards the execution signal and uses the existing failure handling. It never retries automatically. A rejected or canceled reply does not imply server rollback.

`AgentApi` is application code, not a package export. It must authenticate and authorize every request, look up the conversation on the server, check current availability and enforce business rules. Never trust a conversation ID as proof of access. Messages are untrusted content, and this tool may change state.

## Run the example

```bash
npm ci
npm run build:demo
npx playwright install chromium
npm run test:e2e -- stateful-agent.pw.ts --headed
```

The example is intentionally isolated in the local lifecycle fixture: the Playwright runner simulates the server endpoint with per-test state (no external AI service, credentials, or production persistence). It verifies native discovery and invocation, a new document resuming with the original ID, live availability, and an unknown ID. The fixture page also has a manual message form; use Playwright debug mode to interact while the API fixture is active.

Reference: [OpenAI's WebMCP collaboration scenario](https://developers.openai.com/blog/webmcp-with-dots).
