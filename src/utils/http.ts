/** HTTP utilities built on the runtime's native `fetch`.
 *
 * Providers make one `fetch` call per request instead of holding client
 * instances. Timeout is applied via `AbortSignal.timeout`; SSL settings are
 * forwarded through Bun's `tls` fetch extension when available (on other
 * runtimes, disabling verification requires runtime-level configuration such
 * as undici Agents — the settings are accepted but only honored on Bun).
 */

import { readFileSync } from 'node:fs';

import type { SslVerify } from './ssl.js';

export interface HttpClientOptions {
  /** Timeout in seconds. */
  timeout: number;
  /** SSL verification setting (true / false / CA bundle path). */
  sslVerify: SslVerify;
}

export interface RequestOptions {
  headers?: Record<string, string>;
  /** JSON body — serialized automatically and sent as application/json. */
  json?: unknown;
  /** Raw body (takes precedence over `json`). */
  body?: BodyInit;
  method?: string;
  /** Extra abort signal combined with the timeout signal. */
  signal?: AbortSignal;
}

interface TlsAwareRequestInit extends RequestInit {
  tls?: { rejectUnauthorized?: boolean; ca?: string };
}

function buildInit(options: HttpClientOptions, request: RequestOptions): TlsAwareRequestInit {
  const headers: Record<string, string> = { ...request.headers };
  let body = request.body;
  if (body === undefined && request.json !== undefined) {
    headers['Content-Type'] ??= 'application/json';
    body = JSON.stringify(request.json);
  }

  const timeoutSignal = AbortSignal.timeout(options.timeout * 1000);
  const signal = request.signal
    ? AbortSignal.any([timeoutSignal, request.signal])
    : timeoutSignal;

  const init: TlsAwareRequestInit = {
    method: request.method ?? (body !== undefined ? 'POST' : 'GET'),
    headers,
    body,
    signal,
  };

  if (options.sslVerify === false) {
    init.tls = { rejectUnauthorized: false };
  } else if (typeof options.sslVerify === 'string') {
    init.tls = { ca: readFileSync(options.sslVerify, 'utf-8') };
  }

  return init;
}

/** Perform an HTTP request with the provider's timeout and SSL settings. */
export async function httpRequest(
  url: string,
  options: HttpClientOptions,
  request: RequestOptions = {},
): Promise<Response> {
  return fetch(url, buildInit(options, request));
}

/**
 * Read the response body as text for error reporting, tolerating bodies that
 * cannot be read.
 */
export async function safeText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return '';
  }
}

/**
 * Parse a Server-Sent Events response body, yielding the `data:` payload of
 * each event. Skips comments and empty events; stops silently at the end of
 * the stream. Callers decide how to handle sentinel payloads like "[DONE]".
 */
export async function* parseSseStream(response: Response): AsyncGenerator<string> {
  if (!response.body) return;

  const decoder = new TextDecoder();
  let buffer = '';

  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk as Uint8Array, { stream: true });

    let boundary: number;
    // SSE events are separated by a blank line (\n\n or \r\n\r\n)
    while ((boundary = buffer.search(/\r?\n\r?\n/)) !== -1) {
      const rawEvent = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary).replace(/^\r?\n\r?\n/, '');

      const dataLines = rawEvent
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).replace(/^ /, ''));

      if (dataLines.length > 0) {
        yield dataLines.join('\n');
      }
    }
  }

  // Flush any trailing event without a final blank line
  const tail = buffer
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).replace(/^ /, ''));
  if (tail.length > 0) {
    yield tail.join('\n');
  }
}

/**
 * Parse a newline-delimited JSON (NDJSON) response body, yielding each line.
 * Used by providers like Ollama that stream JSON objects per line.
 */
export async function* parseNdjsonStream(response: Response): AsyncGenerator<string> {
  if (!response.body) return;

  const decoder = new TextDecoder();
  let buffer = '';

  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk as Uint8Array, { stream: true });

    let newline: number;
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) yield line;
    }
  }

  const tail = buffer.trim();
  if (tail) yield tail;
}
