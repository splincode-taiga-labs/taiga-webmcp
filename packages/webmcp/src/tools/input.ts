/** Validate JSON object shape before reading any tool arguments. */
export function hasExactInputKeys(
    input: unknown,
    keys: readonly string[],
): input is Record<string, unknown> {
    if (
        typeof input !== 'object' ||
        input === null ||
        Array.isArray(input) ||
        (Object.getPrototypeOf(input) !== Object.prototype &&
            Object.getPrototypeOf(input) !== null)
    ) {
        return false;
    }

    const actualKeys = Reflect.ownKeys(input);

    return (
        actualKeys.length === keys.length &&
        keys.every((key) => {
            const descriptor = Object.getOwnPropertyDescriptor(input, key);

            return descriptor?.enumerable === true && 'value' in descriptor;
        })
    );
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
