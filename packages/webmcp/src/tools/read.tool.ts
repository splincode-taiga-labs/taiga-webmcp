import {tuiWebMcpTextResult} from './result';
import type {TuiWebMcpReadOptions} from './types';

/** Application-controlled, read-only snapshot. Never serialize component internals. */
export function tuiWebMcpReadTool(config: TuiWebMcpReadOptions) {
  return {
    name: config.name,
    description: config.description,
    annotations: {readOnlyHint: true},
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    } as const,
    execute: () => {
      const value = config.read();

      try {
        const text = JSON.stringify(value);

        return text === undefined
          ? tuiWebMcpTextResult('Snapshot is not JSON serializable', true)
          : tuiWebMcpTextResult(text);
      } catch {
        return tuiWebMcpTextResult('Snapshot is not JSON serializable', true);
      }
    },
  };
}
