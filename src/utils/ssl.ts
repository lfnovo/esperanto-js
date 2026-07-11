/** SSL verification configuration utilities for Esperanto providers. */

import { existsSync } from 'node:fs';

export const SSL_VERIFY_ENV_VAR = 'ESPERANTO_SSL_VERIFY';
export const SSL_CA_BUNDLE_ENV_VAR = 'ESPERANTO_SSL_CA_BUNDLE';

/**
 * SSL verification setting:
 * - `true`: verification enabled with the default CA bundle
 * - `false`: verification disabled (insecure)
 * - `string`: path to a custom CA bundle file
 */
export type SslVerify = boolean | string;

function emitSslWarning(): void {
  const message =
    'SSL verification is disabled. This is insecure and should only be used ' +
    'in development/testing environments. For production, use sslCaBundle ' +
    'to specify a custom CA certificate instead.';
  if (typeof process.emitWarning === 'function') {
    process.emitWarning(message, 'EsperantoSslWarning');
  } else {
    console.warn(message);
  }
}

function validateCaBundle(path: string): void {
  if (!existsSync(path)) {
    throw new Error(`CA bundle file not found: ${path}`);
  }
}

function normalizeVerifySsl(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Boolean(value);
  if (typeof value === 'string') {
    const lower = value.toLowerCase();
    if (['false', '0', 'no'].includes(lower)) return false;
    if (['true', '1', 'yes'].includes(lower)) return true;
  }
  throw new Error(`verifySsl must be a boolean, got ${typeof value}: ${String(value)}`);
}

/**
 * Resolve the SSL verification setting using the priority hierarchy:
 *
 * 1. `config.sslCaBundle` (path to custom CA bundle)
 * 2. `config.verifySsl`
 * 3. `ESPERANTO_SSL_CA_BUNDLE` environment variable
 * 4. `ESPERANTO_SSL_VERIFY` environment variable
 * 5. Default: `true` (verification enabled)
 */
export function getSslVerify(config: Record<string, unknown>): SslVerify {
  const caBundle = config.sslCaBundle;
  if (typeof caBundle === 'string' && caBundle) {
    validateCaBundle(caBundle);
    return caBundle;
  }

  if (config.verifySsl !== undefined && config.verifySsl !== null) {
    const validated = normalizeVerifySsl(config.verifySsl);
    if (!validated) emitSslWarning();
    return validated;
  }

  const caBundleEnv = process.env[SSL_CA_BUNDLE_ENV_VAR];
  if (caBundleEnv) {
    validateCaBundle(caBundleEnv);
    return caBundleEnv;
  }

  const verifyEnv = (process.env[SSL_VERIFY_ENV_VAR] ?? '').toLowerCase();
  if (['false', '0', 'no'].includes(verifyEnv)) {
    emitSslWarning();
    return false;
  }

  return true;
}
