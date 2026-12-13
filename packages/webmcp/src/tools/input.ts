/** Validate JSON object shape before reading any tool arguments. */
export function hasExactInputKeys(
  input: unknown,
  keys: readonly string[],
): input is Record<string, unknown> {
  if (
    typeof input !== 'object' ||
    input === null ||
    Array.isArray(input) ||
    (Object.getPrototypeOf(input) !== Object.prototype && Object.getPrototypeOf(input) !== null)
  ) {
    return false;
  }

  const actualKeys = Object.keys(input);

  return actualKeys.length === keys.length && keys.every((key) => actualKeys.includes(key));
}
