import {Component, declareExperimentalWebMcpTool, signal} from '@angular/core';
import {tuiWebMcpTextResult, type TuiWebMcpResult} from '@taiga-ui-labs/webmcp';

interface Quote {
    readonly conversation_id: string;
    readonly version: number;
    readonly fee: number;
}

interface Reply {
    readonly message: string;
    readonly quote?: Quote;
}

@Component({
    selector: 'app-agent-authorization',
    template: `
        <h1>Agent authorization and current terms</h1>
        <label>
            Conversation ID
            <input #id />
        </label>
        <button
            type="button"
            (click)="submit(id.value)"
        >
            Book
        </button>
        <output data-testid="authorization-result">{{ result() }}</output>
        @if (quote(); as current) {
            <p>Current fee: {{ current.fee }} USD (offer {{ current.version }})</p>
            <button
                type="button"
                (click)="approve(current)"
            >
                Approve current fee
            </button>
        }
        <output data-testid="approval-result">{{ approval() }}</output>
    `,
})
export class AgentAuthorization {
    protected readonly result = signal('');
    protected readonly quote = signal<Quote | null>(null);
    protected readonly approval = signal('');

    constructor() {
        void declareExperimentalWebMcpTool({
            name: 'message_agent',
            description:
                'Continue an authorized conversation and book on the approved terms.',
            annotations: {
                readOnlyHint: false,
                consequentialHint: true,
                untrustedContentHint: true,
            },
            inputSchema: {
                type: 'object',
                properties: {
                    message: {type: 'string', minLength: 1, maxLength: 4000},
                    conversation_id: {type: 'string', minLength: 1, maxLength: 256},
                },
                required: ['message', 'conversation_id'],
                additionalProperties: false,
            },
            execute: (input, client) =>
                this.send(input.message, input.conversation_id, client.signal),
        });
    }

    protected submit(id: string): void {
        void this.send('Book', id);
    }

    // Only the human-facing UI calls this endpoint; the message tool has no approval argument.
    protected async approve(quote: Quote): Promise<void> {
        try {
            const response = await fetch('/api/agent-authorization/approve', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(quote),
            });

            this.approval.set(response.ok ? 'Approved' : 'Approval rejected');
        } catch {
            this.approval.set('Approval rejected');
        }
    }

    private async send(
        message: string,
        conversation_id: string,
        signal?: AbortSignal,
    ): Promise<TuiWebMcpResult> {
        try {
            const response = await fetch('/api/agent-authorization/message', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({message, conversation_id}),
                signal,
            });

            // Do not preserve a quote from a previous authorized response after access is denied.
            signal?.throwIfAborted();
            if (response.status === 403) {
                this.quote.set(null);
                this.approval.set('');
                this.result.set('Access denied');

                return tuiWebMcpTextResult('Access denied', true);
            }

            if (!response.ok && response.status !== 409) {
                this.quote.set(null);
                this.approval.set('');
                return tuiWebMcpTextResult('Agent request failed', true);
            }

            const reply = (await response.json()) as Reply;

            signal?.throwIfAborted();
            this.quote.set(reply.quote ?? null);
            this.approval.set('');
            this.result.set(reply.message);

            return tuiWebMcpTextResult(JSON.stringify(reply), !response.ok);
        } catch {
            return tuiWebMcpTextResult('Agent request failed', true);
        }
    }
}
