import {hasExactInputKeys} from './input';
import {resolveToolValue, runTool} from './operation';
import {tuiWebMcpTextResult} from './result';
import type {TuiWebMcpFilterOptions} from './types';

// JSON Schema counts Unicode code points, not UTF-16 code units.
function exceedsMaxLength(query: string, maxLength: number): boolean {
  if (query.length <= maxLength) {
    return false;
  }

  if (query.length > 2 * maxLength) {
    return true;
  }

  const codePoints = query[Symbol.iterator]();

  for (let length = 0; length <= maxLength; length++) {
    if (codePoints.next().done) {
      return false;
    }
  }

  return true;
}

/**
 * Exposes a semantic search/filter operation, never an artificial DOM click.
 * Pass the returned descriptor to Angular's provideExperimentalWebMcpTools.
 */
export function tuiWebMcpFilterTool(config: TuiWebMcpFilterOptions) {
  const maxLength = config.maxLength ?? 120;

  if (!Number.isSafeInteger(maxLength) || maxLength < 1) {
    throw new RangeError('maxLength must be a positive integer');
  }

  return {
    name: config.name,
    description: config.description,
    annotations: {readOnlyHint: false},
    inputSchema: {
      type: 'object',
      properties: {query: {type: 'string', maxLength}},
      required: ['query'],
      additionalProperties: false,
    } as const,
    execute: runTool((input, signal) => {
      if (!hasExactInputKeys(input, ['query'])) {
        return tuiWebMcpTextResult('Invalid tool arguments', true);
      }

      const {query} = input;

      // JSON Schema alone is not a security boundary; validate at runtime.
      if (typeof query !== 'string' || exceedsMaxLength(query, maxLength)) {
        return tuiWebMcpTextResult('Invalid query', true);
      }

      return resolveToolValue(
        () => config.setQuery(query, signal),
        () => tuiWebMcpTextResult('Filter updated'),
        signal,
      );
    }),
  };
}
