import {tuiWebMcpTextResult} from './result';
import type {TuiWebMcpResult} from './types';

export type ToolResult = TuiWebMcpResult | Promise<TuiWebMcpResult>;

function failure(): TuiWebMcpResult {
  return tuiWebMcpTextResult('Tool operation failed', true);
}

/** Keep the initial callback invocation in Angular's synchronous injection context. */
export function runTool<Args extends unknown[]>(
  execute: (...args: Args) => ToolResult,
): (...args: Args) => ToolResult {
  return (...args) => {
    try {
      const result = execute(...args);

      return result instanceof Promise ? result.catch(failure) : result;
    } catch {
      return failure();
    }
  };
}

/** Acknowledge a mutation or serialize a snapshot only once its callback completes. */
export function resolveToolValue(
  value: unknown,
  complete: (value: unknown) => TuiWebMcpResult,
): ToolResult {
  if (
    value !== null &&
    (typeof value === 'object' || typeof value === 'function') &&
    'then' in value &&
    typeof value.then === 'function'
  ) {
    return Promise.resolve(value).then(complete);
  }

  return complete(value);
}
