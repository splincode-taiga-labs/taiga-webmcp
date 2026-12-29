import {exceedsMaxLength, readExactInput} from './input';
import {resolveToolValue, runTool} from './operation';
import {tuiWebMcpTextResult} from './result';
import type {TuiWebMcpSelectionOptions} from './types';

/** Select a stable ID that is currently allowed, not a potentially ambiguous label. */
export function tuiWebMcpSelectionTool(config: TuiWebMcpSelectionOptions) {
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
        annotations: {readOnlyHint: false, untrustedContentHint: true},
        inputSchema: {
            type: 'object',
            properties: {id: idSchema},
            required: ['id'],
            additionalProperties: false,
        } as const,
        execute: runTool((input, signal) => {
            const args = readExactInput(input, ['id']);

            if (!args) {
                return tuiWebMcpTextResult('Invalid tool arguments', true);
            }

            const {id} = args;

            if (
                typeof id !== 'string' ||
                !id ||
                (maxIdLength !== undefined && exceedsMaxLength(id, maxIdLength))
            ) {
                return tuiWebMcpTextResult('Invalid selection ID', true);
            }

            const matches = config.options().filter((item) => item.id === id);
            const [option] = matches;

            if (!option || matches.length !== 1) {
                return tuiWebMcpTextResult('Selection is not available', true);
            }

            const {label} = option;

            if (typeof label !== 'string') {
                return tuiWebMcpTextResult('Selection is not available', true);
            }

            return resolveToolValue(
                () => config.select(id, signal),
                () => tuiWebMcpTextResult('Selected: ' + label),
                signal,
            );
        }),
    };
}
