import {readExactInput} from './input';
import {resolveToolValue, runTool} from './operation';
import {tuiWebMcpTextResult} from './result';
import type {TuiWebMcpSortOptions} from './types';

/** Changes a table's sort state using only application-approved columns. */
export function tuiWebMcpSortTool(config: TuiWebMcpSortOptions) {
    const columns = [...config.columns];

    if (
        !columns.length ||
        columns.some((column) => typeof column !== 'string' || !column) ||
        new Set(columns).size !== columns.length
    ) {
        throw new Error('columns must contain unique, non-empty names');
    }

    return {
        name: config.name,
        description: config.description,
        annotations: {readOnlyHint: false},
        inputSchema: {
            type: 'object',
            properties: {
                column: {type: 'string', enum: columns.slice()},
                direction: {type: 'string', enum: ['asc', 'desc']},
            },
            required: ['column', 'direction'],
            additionalProperties: false,
        } as const,
        execute: runTool((input, signal) => {
            const args = readExactInput(input, ['column', 'direction']);

            if (!args) {
                return tuiWebMcpTextResult('Invalid tool arguments', true);
            }

            const {column, direction} = args;

            if (
                typeof column !== 'string' ||
                !columns.includes(column) ||
                (direction !== 'asc' && direction !== 'desc')
            ) {
                return tuiWebMcpTextResult('Invalid sort column or direction', true);
            }

            return resolveToolValue(
                () => config.setSort({column, direction}, signal),
                () => tuiWebMcpTextResult(`Sorted by ${column} (${direction})`),
                signal,
            );
        }),
    };
}
