import {hasExactInputKeys} from './input';
import {resolveToolValue, runTool} from './operation';
import {tuiWebMcpTextResult} from './result';
import type {TuiWebMcpReadOptions} from './types';

/** Application-controlled, read-only snapshot. Never serialize component internals. */
export function tuiWebMcpReadTool(config: TuiWebMcpReadOptions) {
    const {maxBytes} = config;

    if (maxBytes !== undefined && (!Number.isSafeInteger(maxBytes) || maxBytes <= 0)) {
        throw new Error('maxBytes must be a positive safe integer');
    }

    return {
        name: config.name,
        description: config.description,
        annotations: {readOnlyHint: true, untrustedContentHint: true},
        inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false,
        } as const,
        execute: runTool((input = {}, signal) => {
            if (!hasExactInputKeys(input, [])) {
                return tuiWebMcpTextResult('Invalid tool arguments', true);
            }

            return resolveToolValue(
                () => config.read(signal),
                (value) => {
                    try {
                        const text = JSON.stringify(value);

                        if (text === undefined) {
                            return tuiWebMcpTextResult(
                                'Snapshot is not JSON serializable',
                                true,
                            );
                        }

                        if (
                            maxBytes !== undefined &&
                            (text.length > maxBytes ||
                                new TextEncoder().encode(text).byteLength > maxBytes)
                        ) {
                            return tuiWebMcpTextResult(
                                'Snapshot exceeds the configured byte limit',
                                true,
                            );
                        }

                        return tuiWebMcpTextResult(text);
                    } catch {
                        return tuiWebMcpTextResult(
                            'Snapshot is not JSON serializable',
                            true,
                        );
                    }
                },
                signal,
            );
        }),
    };
}
