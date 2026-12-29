import {exceedsMaxLength, readExactInput} from './input';
import {resolveToolValue, runTool} from './operation';
import {tuiWebMcpTextResult} from './result';

export interface TuiWebMcpAgentMessage {
    readonly message: string;
    readonly conversation_id?: string;
}

export interface TuiWebMcpAgentReply {
    readonly conversation_id: string;
    readonly message: string;
}

export interface TuiWebMcpAgentMessageOptions {
    readonly name: string;
    readonly description: string;
    /** Call the application API, which owns conversation state and authorization. */
    readonly send: (
        input: TuiWebMcpAgentMessage,
        signal?: AbortSignal,
    ) => TuiWebMcpAgentReply | PromiseLike<TuiWebMcpAgentReply>;
}

const MAX_MESSAGE = 4000;
const MAX_ID = 256;
const MAX_REPLY = 16000;

function validText(value: unknown, limit: number): value is string {
    return typeof value === 'string' && !exceedsMaxLength(value, limit) && !!value.trim();
}

/** Relay a message without storing, interpreting or authorizing its conversation ID. */
export function tuiWebMcpAgentMessageTool(config: TuiWebMcpAgentMessageOptions) {
    return {
        name: config.name,
        description: config.description,
        annotations: {readOnlyHint: false, untrustedContentHint: true},
        inputSchema: {
            type: 'object',
            properties: {
                message: {type: 'string', minLength: 1, maxLength: MAX_MESSAGE},
                conversation_id: {type: 'string', minLength: 1, maxLength: MAX_ID},
            },
            required: ['message'],
            additionalProperties: false,
        } as const,
        execute: runTool((input, signal) => {
            const args =
                readExactInput(input, ['message']) ??
                readExactInput(input, ['message', 'conversation_id']);

            if (!args || !validText(args['message'], MAX_MESSAGE)) {
                return tuiWebMcpTextResult('Invalid agent message arguments', true);
            }

            const message = args['message'];
            const id = args['conversation_id'];
            const hasId = Object.prototype.hasOwnProperty.call(args, 'conversation_id');

            if (hasId && !validText(id, MAX_ID)) {
                return tuiWebMcpTextResult('Invalid conversation ID', true);
            }

            const request: TuiWebMcpAgentMessage =
                typeof id === 'string' ? {message, conversation_id: id} : {message};

            return resolveToolValue(
                () => config.send(request, signal),
                (value) => {
                    const reply = readExactInput(value, ['conversation_id', 'message']);

                    if (
                        !reply ||
                        !validText(reply['conversation_id'], MAX_ID) ||
                        !validText(reply['message'], MAX_REPLY)
                    ) {
                        return tuiWebMcpTextResult('Invalid agent reply', true);
                    }

                    return tuiWebMcpTextResult(JSON.stringify(reply));
                },
                signal,
            );
        }),
    };
}
