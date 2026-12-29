import {Component, declareExperimentalWebMcpTool, signal} from '@angular/core';
import {tuiWebMcpTextResult, type TuiWebMcpResult} from '@taiga-ui-labs/webmcp';

@Component({
    selector: 'app-agent-idempotency',
    template: `
        <h1>Agent operation retries</h1>
        <p>
            Repeat the same request ID for the same operation. The API decides whether to
            replay it.
        </p>
        <label>
            Message
            <input #message />
        </label>
        <label>
            Request ID
            <input #id />
        </label>
        <button
            type="button"
            (click)="submit(message.value, id.value)"
        >
            Send
        </button>
        <output data-testid="booking-result">{{ result() }}</output>
    `,
})
export class AgentIdempotency {
    protected readonly result = signal('');

    constructor() {
        void declareExperimentalWebMcpTool({
            name: 'message_agent',
            description:
                'Book an appointment. Reuse request_id only when retrying the same operation.',
            annotations: {
                readOnlyHint: false,
                consequentialHint: true,
                untrustedContentHint: true,
            },
            inputSchema: {
                type: 'object',
                properties: {
                    message: {type: 'string', minLength: 1, maxLength: 4000},
                    request_id: {type: 'string', minLength: 1, maxLength: 256},
                },
                required: ['message', 'request_id'],
                additionalProperties: false,
            },
            execute: (input, client) =>
                this.send(input.message, input.request_id, client.signal),
        });
    }

    protected submit(message: string, id: string): void {
        void this.send(message, id);
    }

    private async send(
        message: string,
        request_id: string,
        signal?: AbortSignal,
    ): Promise<TuiWebMcpResult> {
        try {
            const response = await fetch('/api/agent-idempotency', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({message, request_id}),
                signal,
            });

            if (response.status === 409) {
                return tuiWebMcpTextResult(
                    'Request ID conflicts with a previous operation',
                    true,
                );
            }

            if (!response.ok) {
                return tuiWebMcpTextResult('Booking request failed', true);
            }

            const text = await response.text();

            signal?.throwIfAborted();
            this.result.set(text);

            return tuiWebMcpTextResult(text);
        } catch {
            return tuiWebMcpTextResult('Booking request failed', true);
        }
    }
}
