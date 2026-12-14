import {hasExactInputKeys} from './input';
import {resolveToolValue, runTool} from './operation';
import {tuiWebMcpTextResult} from './result';
import type {TuiWebMcpSelectionOptions} from './types';

/** Select a stable ID that is currently allowed, not a potentially ambiguous label. */
export function tuiWebMcpSelectionTool(config: TuiWebMcpSelectionOptions) {
  return {
    name: config.name,
    description: config.description,
    annotations: {readOnlyHint: false, untrustedContentHint: true},
    inputSchema: {
      type: 'object',
      properties: {id: {type: 'string', minLength: 1}},
      required: ['id'],
      additionalProperties: false,
    } as const,
    execute: runTool((input, signal) => {
      if (!hasExactInputKeys(input, ['id'])) {
        return tuiWebMcpTextResult('Invalid tool arguments', true);
      }

      const {id} = input;

      if (typeof id !== 'string' || !id) {
        return tuiWebMcpTextResult('Invalid selection ID', true);
      }

      const matches = config.options().filter((item) => item.id === id);
      const [option] = matches;

      if (!option || matches.length !== 1) {
        return tuiWebMcpTextResult('Selection is not available', true);
      }

      return resolveToolValue(
        () => config.select(option.id, signal),
        () => tuiWebMcpTextResult('Selected: ' + option.label),
        signal,
      );
    }),
  };
}
