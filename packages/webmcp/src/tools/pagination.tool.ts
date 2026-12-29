import {readExactInput} from './input';
import {resolveToolValue, runTool} from './operation';
import {tuiWebMcpTextResult} from './result';
import type {TuiWebMcpPaginationOptions} from './types';

/** Navigates a zero-based page index, consistent with Taiga UI TablePagination. */
export function tuiWebMcpPaginationTool(config: TuiWebMcpPaginationOptions) {
    const pageSizes = [...config.pageSizes];

    if (
        !pageSizes.length ||
        pageSizes.some((size) => !Number.isSafeInteger(size) || size <= 0) ||
        new Set(pageSizes).size !== pageSizes.length
    ) {
        throw new Error('pageSizes must contain unique positive integers');
    }

    return {
        name: config.name,
        description: config.description,
        annotations: {readOnlyHint: false},
        inputSchema: {
            type: 'object',
            properties: {
                page: {type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER},
                size: {type: 'integer', enum: pageSizes.slice()},
            },
            required: ['page', 'size'],
            additionalProperties: false,
        } as const,
        execute: runTool((input, signal) => {
            const args = readExactInput(input, ['page', 'size']);

            if (!args) {
                return tuiWebMcpTextResult('Invalid tool arguments', true);
            }

            const {page, size} = args;

            if (
                typeof page !== 'number' ||
                typeof size !== 'number' ||
                !Number.isSafeInteger(page) ||
                !Number.isSafeInteger(size) ||
                !pageSizes.includes(size) ||
                page < 0
            ) {
                return tuiWebMcpTextResult('Invalid page index or size', true);
            }

            const total = config.getTotal();

            if (!Number.isSafeInteger(total) || total < 0) {
                return tuiWebMcpTextResult('Invalid total item count', true);
            }

            const lastPage = Math.max(0, Math.ceil(total / size) - 1);

            if (page > lastPage) {
                return tuiWebMcpTextResult(
                    `Page out of range (last page: ${lastPage})`,
                    true,
                );
            }

            return resolveToolValue(
                () => config.setPagination({page, size}, signal),
                () =>
                    tuiWebMcpTextResult(
                        `Showing page ${page} (size ${size}; total ${total})`,
                    ),
                signal,
            );
        }),
    };
}
