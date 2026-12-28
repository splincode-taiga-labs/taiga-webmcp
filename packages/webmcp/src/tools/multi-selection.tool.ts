import {exceedsMaxLength, readExactInput} from './input';
import {resolveToolValue, runTool} from './operation';
import {tuiWebMcpTextResult} from './result';
import type {TuiWebMcpMultiSelectionOptions} from './types';

/**
 * Replaces a multiselection by stable IDs rather than by labels or DOM events.
 * All IDs must be currently allowed: invalid selections never partially apply.
 */
export function tuiWebMcpMultiSelectionTool(config: TuiWebMcpMultiSelectionOptions) {
    const maxSelection = config.maxSelection ?? 100;

    if (!Number.isSafeInteger(maxSelection) || maxSelection < 1) {
        throw new RangeError('maxSelection must be a positive safe integer');
    }

    const maxIdLength = config.maxIdLength;

    if (
        maxIdLength !== undefined &&
        (!Number.isSafeInteger(maxIdLength) || maxIdLength < 1)
    ) {
        throw new RangeError('maxIdLength must be a positive safe integer');
    }

    const idSchema = {
        type: 'string',
        minLength: 1,
        ...(maxIdLength === undefined ? {} : {maxLength: maxIdLength}),
    } as const;

    return {
        name: config.name,
        description: config.description,
        annotations: {readOnlyHint: false},
        inputSchema: {
            type: 'object',
            properties: {
                ids: {
                    type: 'array',
                    items: idSchema,
                    uniqueItems: true,
                    maxItems: maxSelection,
                },
            },
            required: ['ids'],
            additionalProperties: false,
        } as const,
        execute: runTool((input, signal) => {
            const args = readExactInput(input, ['ids']);

            if (!args) {
                return tuiWebMcpTextResult('Invalid tool arguments', true);
            }

            const {ids} = args;

            if (!Array.isArray(ids)) {
                return tuiWebMcpTextResult('Invalid selection IDs', true);
            }

            const length: unknown = Object.getOwnPropertyDescriptor(ids, 'length')?.value;

            if (
                typeof length !== 'number' ||
                !Number.isSafeInteger(length) ||
                length < 0 ||
                length > maxSelection
            ) {
                return tuiWebMcpTextResult('Invalid selection IDs', true);
            }

            const selectedIds: string[] = [];

            // Direct callers can override the iterator or supply sparse/accessor-backed
            // arrays. Validate the same bounded, dense indexed values as JSON input.
            for (let index = 0; index < length; index++) {
                const id: unknown = Object.getOwnPropertyDescriptor(ids, index)?.value;

                if (
                    typeof id !== 'string' ||
                    !id ||
                    (maxIdLength !== undefined && exceedsMaxLength(id, maxIdLength))
                ) {
                    return tuiWebMcpTextResult('Invalid selection IDs', true);
                }

                selectedIds.push(id);
            }

            if (new Set(selectedIds).size !== selectedIds.length) {
                return tuiWebMcpTextResult('Duplicate selection IDs', true);
            }

            const allowedIds = new Set<string>();

            for (const option of config.options()) {
                const id = option?.id;

                if (typeof id !== 'string' || !id || allowedIds.has(id)) {
                    return tuiWebMcpTextResult('Selection is not available', true);
                }

                allowedIds.add(id);
            }

            if (selectedIds.some((id) => !allowedIds.has(id))) {
                return tuiWebMcpTextResult('Selection is not available', true);
            }

            return resolveToolValue(
                () => config.select(selectedIds, signal),
                () => tuiWebMcpTextResult(`Selected ${selectedIds.length} items`),
                signal,
            );
        }),
    };
}
