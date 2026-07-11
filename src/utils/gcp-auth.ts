/** Minimal, dependency-free Google Cloud authentication.
 *
 * Supports the OAuth2 JWT-bearer flow for service-account JSON credentials
 * (RS256-signed via node:crypto) with a gcloud CLI fallback, mirroring the
 * Python provider's credential priority:
 *
 * 1. Static access token supplied by the caller
 * 2. Service-account JSON file (explicit path or GOOGLE_APPLICATION_CREDENTIALS)
 * 3. `gcloud auth application-default print-access-token`
 *
 * Tokens are cached until shortly before expiry.
 */

import { createSign } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const CLOUD_PLATFORM_SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
/** Refresh tokens five minutes before they actually expire. */
const EXPIRY_BUFFER_SECONDS = 300;

/** Relevant fields of a Google service-account JSON key file. */
export interface ServiceAccountCredentials {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

/** Load and validate a service-account JSON key file. */
export function loadServiceAccount(path: string): ServiceAccountCredentials {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf-8'));
  } catch (e) {
    throw new Error(
      `Failed to load service account credentials from ${path}: ${
        e instanceof Error ? e.message : String(e)
      }`,
    );
  }
  const creds = parsed as Partial<ServiceAccountCredentials>;
  if (!creds.client_email || !creds.private_key) {
    throw new Error(
      `Invalid service account credentials in ${path}: missing client_email or private_key`,
    );
  }
  return creds as ServiceAccountCredentials;
}

/** Build an RS256-signed JWT assertion for the OAuth2 JWT-bearer grant. */
export function createSignedJwt(
  credentials: ServiceAccountCredentials,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const tokenUri = credentials.token_uri ?? DEFAULT_TOKEN_URI;
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(
    JSON.stringify({
      iss: credentials.client_email,
      scope: CLOUD_PLATFORM_SCOPE,
      aud: tokenUri,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );
  const signingInput = `${header}.${claims}`;

  const signer = createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = signer.sign(credentials.private_key).toString('base64url');

  return `${signingInput}.${signature}`;
}

/** Exchange a signed JWT assertion for an OAuth2 access token. */
export async function exchangeJwtForAccessToken(
  credentials: ServiceAccountCredentials,
): Promise<{ accessToken: string; expiresIn: number }> {
  const tokenUri = credentials.token_uri ?? DEFAULT_TOKEN_URI;
  const assertion = createSignedJwt(credentials);

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const response = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    let text = '';
    try {
      text = await response.text();
    } catch {
      // ignore unreadable bodies
    }
    throw new Error(`Failed to exchange JWT for access token (${response.status}): ${text}`);
  }

  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Token exchange response did not include an access_token');
  }
  return { accessToken: data.access_token, expiresIn: data.expires_in ?? 3600 };
}

export interface GcpAuthOptions {
  /** Static access token; when set, no credential exchange happens. */
  accessToken?: string;
  /** Path to a service-account JSON key file. */
  credentialsFile?: string;
}

/** Resolves and caches Google Cloud access tokens. */
export class GcpAuth {
  private readonly staticToken?: string;
  private readonly credentialsFile?: string;
  private cachedToken: string | null = null;
  private tokenExpiry = 0;

  constructor(options: GcpAuthOptions = {}) {
    this.staticToken = options.accessToken;
    this.credentialsFile = options.credentialsFile ?? process.env.GOOGLE_APPLICATION_CREDENTIALS;
  }

  /** Get a valid access token, refreshing/caching as needed. */
  async getAccessToken(): Promise<string> {
    if (this.staticToken) return this.staticToken;

    const now = Math.floor(Date.now() / 1000);
    if (this.cachedToken && now < this.tokenExpiry - EXPIRY_BUFFER_SECONDS) {
      return this.cachedToken;
    }

    if (this.credentialsFile) {
      // Explicit credentials — errors must propagate so the user doesn't
      // silently fall back to a different identity.
      const credentials = loadServiceAccount(this.credentialsFile);
      const { accessToken, expiresIn } = await exchangeJwtForAccessToken(credentials);
      this.cachedToken = accessToken;
      this.tokenExpiry = now + expiresIn;
      return accessToken;
    }

    try {
      const { stdout } = await execFileAsync('gcloud', [
        'auth',
        'application-default',
        'print-access-token',
      ]);
      this.cachedToken = stdout.trim();
      this.tokenExpiry = now + 3600; // gcloud tokens typically last 1 hour
      return this.cachedToken;
    } catch (e) {
      throw new Error(
        'Failed to get access token. Either set accessToken / credentialsFile / ' +
          'GOOGLE_APPLICATION_CREDENTIALS, or authenticate with ' +
          `'gcloud auth application-default login': ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
}
