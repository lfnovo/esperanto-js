import { afterEach, describe, expect, test } from 'bun:test';

import { httpRequest, parseNdjsonStream, parseSseStream } from '../../src/utils/http.js';
import { jsonResponse, mockFetch, sseResponse, type FetchMock } from '../helpers/mock-fetch.js';

let mock: FetchMock | null = null;

afterEach(() => {
  mock?.restore();
  mock = null;
});

describe('httpRequest', () => {
  test('serializes JSON body and sets content type', async () => {
    mock = mockFetch(() => jsonResponse({ ok: true }));
    const response = await httpRequest(
      'https://api.example.com/v1/chat',
      { timeout: 30, sslVerify: true },
      { json: { hello: 'world' }, headers: { Authorization: 'Bearer x' } },
    );
    expect(response.status).toBe(200);
    const req = mock.requests[0]!;
    expect(req.method).toBe('POST');
    expect(req.headers['content-type']).toBe('application/json');
    expect(req.headers['authorization']).toBe('Bearer x');
    expect(req.json).toEqual({ hello: 'world' });
  });

  test('defaults to GET without body', async () => {
    mock = mockFetch(() => jsonResponse({}));
    await httpRequest('https://api.example.com/v1/models', {
      timeout: 30,
      sslVerify: true,
    });
    expect(mock.requests[0]!.method).toBe('GET');
  });
});

describe('parseSseStream', () => {
  test('yields data payloads', async () => {
    const response = sseResponse([{ a: 1 }, { b: 2 }, '[DONE]']);
    const events: string[] = [];
    for await (const data of parseSseStream(response)) {
      events.push(data);
    }
    expect(events).toEqual(['{"a":1}', '{"b":2}', '[DONE]']);
  });

  test('handles CRLF separators and multi-line data', async () => {
    const body = 'event: message\r\ndata: line1\r\ndata: line2\r\n\r\ndata: last\r\n\r\n';
    const response = new Response(body);
    const events: string[] = [];
    for await (const data of parseSseStream(response)) {
      events.push(data);
    }
    expect(events).toEqual(['line1\nline2', 'last']);
  });

  test('flushes trailing event without final blank line', async () => {
    const response = new Response('data: tail');
    const events: string[] = [];
    for await (const data of parseSseStream(response)) {
      events.push(data);
    }
    expect(events).toEqual(['tail']);
  });

  test('skips comments and events without data', async () => {
    const response = new Response(': keepalive\n\nevent: ping\n\ndata: real\n\n');
    const events: string[] = [];
    for await (const data of parseSseStream(response)) {
      events.push(data);
    }
    expect(events).toEqual(['real']);
  });
});

describe('parseNdjsonStream', () => {
  test('yields each non-empty line', async () => {
    const response = new Response('{"a":1}\n\n{"b":2}\n{"c":3}');
    const lines: string[] = [];
    for await (const line of parseNdjsonStream(response)) {
      lines.push(line);
    }
    expect(lines).toEqual(['{"a":1}', '{"b":2}', '{"c":3}']);
  });
});
