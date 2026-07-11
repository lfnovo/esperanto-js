/** Timeout configuration utilities for Esperanto providers. */

export type ProviderType =
  | 'language'
  | 'embedding'
  | 'reranker'
  | 'speech_to_text'
  | 'text_to_speech';

/** Default timeout values by provider type (in seconds). */
export const DEFAULT_TIMEOUTS: Record<ProviderType, number> = {
  language: 60,
  embedding: 60,
  reranker: 60,
  speech_to_text: 300, // file processing needs longer timeouts
  text_to_speech: 300,
};

/** Environment variable names for timeout configuration. */
export const TIMEOUT_ENV_VARS: Record<ProviderType, string> = {
  language: 'ESPERANTO_LLM_TIMEOUT',
  embedding: 'ESPERANTO_EMBEDDING_TIMEOUT',
  reranker: 'ESPERANTO_RERANKER_TIMEOUT',
  speech_to_text: 'ESPERANTO_STT_TIMEOUT',
  text_to_speech: 'ESPERANTO_TTS_TIMEOUT',
};

/**
 * Validate a timeout value (in seconds) and return it as a number.
 *
 * @throws {Error} If the timeout is not a positive number <= 3600.
 */
export function validateTimeout(timeout: unknown): number {
  if (typeof timeout !== 'number' || Number.isNaN(timeout)) {
    throw new Error(`Timeout must be a number, got ${typeof timeout}`);
  }
  if (timeout <= 0) {
    throw new Error(`Timeout must be positive, got ${timeout}`);
  }
  if (timeout > 3600) {
    throw new Error(`Timeout cannot exceed 3600 seconds (1 hour), got ${timeout}`);
  }
  return timeout;
}

/**
 * Resolve the timeout (in seconds) using the priority hierarchy:
 *
 * 1. `config.timeout`
 * 2. Environment variable (e.g. `ESPERANTO_LLM_TIMEOUT`)
 * 3. Provider type default (60s for most, 300s for STT/TTS)
 */
export function getTimeout(
  config: Record<string, unknown>,
  providerType: ProviderType,
): number {
  if (config.timeout !== undefined && config.timeout !== null) {
    return validateTimeout(config.timeout);
  }

  const envVar = TIMEOUT_ENV_VARS[providerType];
  const envTimeout = process.env[envVar];
  if (envTimeout) {
    const parsed = Number(envTimeout);
    try {
      return validateTimeout(parsed);
    } catch (e) {
      throw new Error(
        `Invalid timeout value in environment variable ${envVar}=${envTimeout}: ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }
  }

  return DEFAULT_TIMEOUTS[providerType];
}
