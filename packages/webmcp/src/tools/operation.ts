import type {WebMcpClient} from '@angular/core';

import {tuiWebMcpTextResult} from './result';
import type {TuiWebMcpResult} from './types';

export type ToolResult = TuiWebMcpResult | Promise<TuiWebMcpResult>;

function failure(signal?: AbortSignal): TuiWebMcpResult {
    return signal?.aborted
        ? tuiWebMcpTextResult('Tool operation canceled', true)
        : tuiWebMcpTextResult('Tool operation failed', true);
}

/** Keep the initial callback invocation in Angular's synchronous injection context. */
export function runTool(
    execute: (input: unknown, signal: AbortSignal | undefined) => ToolResult,
): (input?: unknown, client?: WebMcpClient) => ToolResult {
    return (input, client) => {
        const signal = client?.signal;

        if (signal?.aborted) {
            return failure(signal);
        }

        try {
            const result = execute(input, signal);
            const finish = (value: TuiWebMcpResult) =>
                signal?.aborted ? failure(signal) : value;

            if (!(result instanceof Promise)) {
                return finish(result);
            }

            if (!signal) {
                return result.then(finish, () => failure());
            }

            return new Promise<TuiWebMcpResult>((resolve) => {
                const settle = (value: TuiWebMcpResult): void => {
                    signal.removeEventListener('abort', cancel);
                    resolve(value);
                };
                const cancel = (): void => settle(failure(signal));

                signal.addEventListener('abort', cancel, {once: true});
                // Observe late rejection even after the caller receives cancellation.
                void result.then((value) => settle(finish(value)), cancel);

                if (signal.aborted) {
                    cancel();
                }
            });
        } catch {
            return failure(signal);
        }
    };
}

/** Acknowledge a mutation or serialize a snapshot only once its callback completes. */
export function resolveToolValue(
    read: () => unknown,
    complete: (value: unknown) => TuiWebMcpResult,
    signal?: AbortSignal,
): ToolResult {
    // A synchronous validation callback can abort the operation before mutation.
    if (signal?.aborted) {
        return failure(signal);
    }

    const value = read();
    const finish = (resolved: unknown) =>
        signal?.aborted ? failure(signal) : complete(resolved);

    if (value !== null && (typeof value === 'object' || typeof value === 'function')) {
        const then: unknown = Reflect.get(value, 'then');

        if (typeof then === 'function') {
            // Like native Promise resolution, look up then only once and keep its receiver.
            return Promise.resolve({
                then: (
                    resolve: (result: unknown) => void,
                    reject: (reason: unknown) => void,
                ) => {
                    Reflect.apply(then, value, [resolve, reject]);
                },
            }).then(finish);
        }
    }

    return finish(value);
}
