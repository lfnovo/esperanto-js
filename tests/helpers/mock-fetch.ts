/** Test helper for mocking the global fetch. */

export interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  /** Raw body text (for JSON requests). Null for FormData bodies. */
  body: string | null;
  /** Parsed JSON body, when the body is valid JSON. */
  json: unknown;
  /** FormData body, when present. */
  formData: FormData | null;
}

export type FetchHandler = (
  url: string,
  init: RequestInit,
  request: RecordedRequest,
) => Response | Promise<Response>;

export interface FetchMock {
  /** All requests received, in order. */
  requests: RecordedRequest[];
  /** Restore the original global fetch. */
  restore: () => void;
}

async function recordRequest(url: string, init: RequestInit): Promise<RecordedRequest> {
  const headers: Record<string, string> = {};
  new Headers(init.headers).forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  let body: string | null = null;
  let json: unknown = null;
  let formData: FormData | null = null;

  if (init.body instanceof FormData) {
    formData = init.body;
  } else if (typeof init.body === 'string') {
    body = init.body;
    try {
      json = JSON.parse(init.body);
    } catch {
      // non-JSON body
    }
  } else if (init.body instanceof Uint8Array || init.body instanceof ArrayBuffer) {
    body = new TextDecoder().decode(
      init.body instanceof ArrayBuffer ? new Uint8Array(init.body) : init.body,
    );
  }

  return { url, method: init.method ?? 'GET', headers, body, json, formData };
}

/**
 * Replace the global fetch with a handler. Always call `restore()` (e.g. in
 * afterEach) to put the original fetch back.
 */
export function mockFetch(handler: FetchHandler): FetchMock {
  const original = globalThis.fetch;
  const requests: RecordedRequest[] = [];

  globalThis.fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const recorded = await recordRequest(url, init);
    requests.push(recorded);
    return handler(url, init, recorded);
  }) as typeof fetch;

  return {
    requests,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

/** Build a JSON Response. */
export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Build an error Response with a text body. */
export function errorResponse(status: number, body = ''): Response {
  return new Response(body, { status });
}

/**
 * Build a Server-Sent Events streaming Response. Each entry becomes one
 * `data: <entry>` event. Pass objects to have them JSON-stringified.
 */
export function sseResponse(events: Array<string | object>): Response {
  const payload = events
    .map((e) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`)
    .join('');
  return new Response(payload, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

/**
 * Build a newline-delimited JSON streaming Response (Ollama-style). Each
 * entry becomes one line.
 */
export function ndjsonResponse(events: Array<string | object>): Response {
  const payload = events
    .map((e) => `${typeof e === 'string' ? e : JSON.stringify(e)}\n`)
    .join('');
  return new Response(payload, {
    status: 200,
    headers: { 'Content-Type': 'application/x-ndjson' },
  });
}

/** Build a binary Response (e.g. TTS audio). */
export function binaryResponse(
  data: Uint8Array,
  contentType = 'audio/mpeg',
  status = 200,
): Response {
  return new Response(data.slice(), { status, headers: { 'Content-Type': contentType } });
}
