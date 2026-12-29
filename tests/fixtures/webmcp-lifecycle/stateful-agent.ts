import {Component, declareExperimentalWebMcpTool, signal} from '@angular/core';
import {
    type TuiWebMcpAgentMessage,
    type TuiWebMcpAgentReply,
    tuiWebMcpAgentMessageTool,
} from '@taiga-ui-labs/webmcp';

@Component({
    selector: 'app-stateful-agent',
    template: `
        <h1>Resumable agent messages</h1>
        <p>Use the application API fixture to start or resume a conversation.</p>
        <label>
            Message
            <input #message />
        </label>
        <label>
            Conversation ID
            <input #id />
        </label>
        <button
            type="button"
            (click)="submit(message.value, id.value)"
        >
            Send
        </button>
        <output data-testid="agent-reply">{{ reply() }}</output>
    `,
})
export class StatefulAgent {
    protected readonly reply = signal('');

    constructor() {
        void declareExperimentalWebMcpTool(
            tuiWebMcpAgentMessageTool({
                name: 'message_agent',
                description:
                    'Ask about appointment availability or resume a saved request.',
                send: (input, signal) => this.send(input, signal),
            }),
        );
    }

    protected submit(message: string, id: string): void {
        void this.send(id ? {message, conversation_id: id} : {message}).catch(() => {
            this.reply.set('Agent API unavailable');
        });
    }

    private async send(
        input: TuiWebMcpAgentMessage,
        signal?: AbortSignal,
    ): Promise<TuiWebMcpAgentReply> {
        const response = await fetch('/api/stateful-agent', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(input),
            signal,
        });

        if (!response.ok) {
            throw new Error('Agent request failed');
        }

        // The fixture API returns this exact projection; production clients validate responses.
        const reply = (await response.json()) as TuiWebMcpAgentReply;

        signal?.throwIfAborted();
        this.reply.set(reply.message);

        return reply;
    }
}
