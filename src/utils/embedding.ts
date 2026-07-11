/** Embedding validation utilities. */

/**
 * Validate and decode a raw embedding value from a provider response.
 *
 * @throws {Error} If the embedding is null, empty, or contains null values.
 */
export function validateAndDecodeEmbedding(idx: number, raw: unknown): number[] {
  if (
    raw == null ||
    !Array.isArray(raw) ||
    raw.length === 0 ||
    raw.some((v) => v == null)
  ) {
    throw new Error(
      `Embedding at index ${idx} is null, empty, or contains null values. ` +
        'This typically happens when the input is too short or contains only special tokens. ' +
        'Consider filtering very short inputs before embedding.',
    );
  }
  return raw.map((v) => Number(v));
}
