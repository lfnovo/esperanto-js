/** Internal helpers shared by embedding providers (not part of the public API). */

/** Config keys consumed by the provider infrastructure, never sent on the wire. */
const RESERVED_KEYS = new Set([
  'modelName',
  'apiKey',
  'baseUrl',
  'organization',
  'timeout',
  'verifySsl',
  'sslCaBundle',
]);

/** Advanced feature keys, filtered out for providers without native support. */
const ADVANCED_FEATURE_KEYS = new Set([
  'taskType',
  'lateChunking',
  'outputDimensions',
  'truncateAtMaxLength',
]);

/**
 * Extract extra config entries that should be passed through to the API
 * payload (mirror of the Python `_get_api_kwargs`): reserved provider keys
 * and unsupported advanced-feature keys are removed, everything else is
 * forwarded as-is.
 */
export function extraApiConfig(
  config: Record<string, unknown>,
  excludeKeys: readonly string[] = [],
): Record<string, unknown> {
  const extras: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config)) {
    if (value === undefined) continue;
    if (RESERVED_KEYS.has(key)) continue;
    if (ADVANCED_FEATURE_KEYS.has(key)) continue;
    if (excludeKeys.includes(key)) continue;
    extras[key] = value;
  }
  return extras;
}
