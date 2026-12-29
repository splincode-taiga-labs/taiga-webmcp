import {describe, expect, it, vi} from 'vitest';

import {tuiWebMcpAgentMessageTool} from './agent-message.tool';

const config = {name: 'message_agent', description: 'Message the site agent'};
const reply = {conversation_id: 'opaque-id', message: 'Try again later'};

describe('agent message tool', () => {
    it('forwards a first message and a resumed message without changing the opaque ID', async () => {
        const send = vi.fn(() => Promise.resolve(reply));
        const tool = tuiWebMcpAgentMessageTool({...config, send});

        expect(tool.inputSchema.required).toEqual(['message']);
        expect(await tool.execute({message: 'Check'})).toEqual({
            content: [{type: 'text', text: JSON.stringify(reply)}],
        });
        expect(
            await tool.execute({message: 'Again', conversation_id: ' opaque '}),
        ).toEqual({
            content: [{type: 'text', text: JSON.stringify(reply)}],
        });
        expect(send.mock.calls).toEqual([
            [{message: 'Check'}, undefined],
            [{message: 'Again', conversation_id: ' opaque '}, undefined],
        ]);
    });

    it('rejects malformed, oversized and extra arguments without calling the API', () => {
        const send = vi.fn(() => reply);
        const tool = tuiWebMcpAgentMessageTool({...config, send});
        const getter = vi.fn(() => 'secret');
        const accessor = Object.defineProperty({}, 'message', {
            enumerable: true,
            get: getter,
        });

        for (const input of [
            undefined,
            {},
            {message: ' '},
            {message: 'x'.repeat(4001)},
            {message: 'ok', conversation_id: undefined},
            {message: 'ok', conversation_id: ''},
            {message: 'ok', conversation_id: 'x'.repeat(257)},
            {message: 'ok', user: 'admin'},
            accessor,
        ]) {
            expect(tool.execute(input)).toMatchObject({isError: true});
        }

        expect(getter).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
    });

    it('accepts Unicode limits and rejects malformed replies', () => {
        const tool = tuiWebMcpAgentMessageTool({
            ...config,
            send: () => ({...reply, message: ''}),
        });

        expect(tool.execute({message: '😀'.repeat(4000)})).toMatchObject({
            content: [{type: 'text', text: 'Invalid agent reply'}],
            isError: true,
        });
    });

    it('redacts transport failures and does not invoke an aborted call', async () => {
        const send = vi.fn(() => Promise.reject(new Error('private token')));
        const tool = tuiWebMcpAgentMessageTool({...config, send});
        const controller = new AbortController();

        expect(await tool.execute({message: 'Check'})).toEqual({
            content: [{type: 'text', text: 'Tool operation failed'}],
            isError: true,
        });
        controller.abort();
        expect(
            tool.execute({message: 'Check'}, {signal: controller.signal}),
        ).toMatchObject({
            isError: true,
        });
        expect(send).toHaveBeenCalledTimes(1);
    });
});
