/** Snapshot the exact JSON data properties without invoking property reads. */
export function readExactInput(
    input: unknown,
    keys: readonly string[],
): Record<string, unknown> | null {
    if (
        typeof input !== 'object' ||
        input === null ||
        Array.isArray(input) ||
        (Object.getPrototypeOf(input) !== Object.prototype &&
            Object.getPrototypeOf(input) !== null)
    ) {
        return null;
    }

    const actualKeys = Reflect.ownKeys(input);

    if (
        actualKeys.length !== keys.length ||
        keys.some((key) => !actualKeys.includes(key))
    ) {
        return null;
    }

    const args: Record<string, unknown> = {};

    for (const key of keys) {
        const descriptor = Object.getOwnPropertyDescriptor(input, key);

        if (!descriptor?.enumerable || !('value' in descriptor)) {
            return null;
        }

        args[key] = descriptor.value;
    }

    return args;
}

// JSON Schema counts Unicode code points, not UTF-16 code units.
export function exceedsMaxLength(query: string, maxLength: number): boolean {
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
