import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { VertexLanguageModel } from '../../../src/providers/llm/vertex.js';
import {
  createSignedJwt,
  loadServiceAccount,
  GcpAuth,
} from '../../../src/utils/gcp-auth.js';
import { ToolCallValidationError } from '../../../src/types/exceptions.js';
import type { Tool } from '../../../src/types/tools.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const sampleTools: Tool[] = [
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Get the current weather for a location',
      parameters: {
        type: 'object',
        properties: {
          location: { type: 'string' },
          unit: { type: 'string', enum: ['celsius', 'fahrenheit'] },
        },
        required: ['location'],
      },
    },
  },
];

function chatResponse(overrides: Record<string, unknown> = {}) {
  return {
    candidates: [
      {
        content: { parts: [{ text: 'Test response' }], role: 'model' },
        finishReason: 'STOP',
      },
    ],
    usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 10, totalTokenCount: 15 },
    ...overrides,
  };
}

function toolCallResponse() {
  return chatResponse({
    candidates: [
      {
        content: {
          parts: [{ functionCall: { name: 'get_weather', args: { location: 'Tokyo' } } }],
          role: 'model',
        },
        finishReason: 'STOP',
      },
    ],
  });
}

const ENV_KEYS = [
  'VERTEX_PROJECT',
  'GOOGLE_CLOUD_PROJECT',
  'VERTEX_LOCATION',
  'GOOGLE_APPLICATION_CREDENTIALS',
] as const;

describe('VertexLanguageModel', () => {
  let mock: FetchMock | null = null;
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  const model = (config: Record<string, unknown> = {}, name?: string) =>
    new VertexLanguageModel(name, {
      projectId: 'test-project',
      accessToken: 'test-token',
      ...config,
    });

  describe('initialization', () => {
    test('provider name and default model', () => {
      const m = model();
      expect(m.provider).toBe('vertex');
      expect(m.getModelName()).toBe('gemini-2.0-flash');
    });

    test('project from config, location default', () => {
      const m = model();
      expect(m.projectId).toBe('test-project');
      expect(m.location).toBe('us-central1');
      expect(m.baseUrl).toBe('https://us-central1-aiplatform.googleapis.com/v1');
    });

    test('project and location from environment', () => {
      process.env.VERTEX_PROJECT = 'env-project';
      process.env.VERTEX_LOCATION = 'europe-west1';
      const m = new VertexLanguageModel(undefined, { accessToken: 't' });
      expect(m.projectId).toBe('env-project');
      expect(m.location).toBe('europe-west1');
      expect(m.baseUrl).toBe('https://europe-west1-aiplatform.googleapis.com/v1');
    });

    test('GOOGLE_CLOUD_PROJECT fallback', () => {
      process.env.GOOGLE_CLOUD_PROJECT = 'gcp-project';
      expect(new VertexLanguageModel(undefined, { accessToken: 't' }).projectId).toBe(
        'gcp-project',
      );
    });

    test('throws without project id', () => {
      expect(() => new VertexLanguageModel()).toThrow(/VERTEX_PROJECT/);
    });
  });

  describe('chatComplete', () => {
    test('posts to model path with bearer token and normalizes response', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      const m = model({ maxTokens: 100, temperature: 0.7, topP: 0.8 });

      const result = await m.chatComplete([
        { role: 'system', content: 'Be helpful.' },
        { role: 'user', content: 'Hello!' },
      ]);

      const req = mock.requests[0]!;
      expect(req.url).toBe(
        'https://us-central1-aiplatform.googleapis.com/v1/projects/test-project/locations/us-central1/publishers/google/models/gemini-2.0-flash:generateContent',
      );
      expect(req.headers.authorization).toBe('Bearer test-token');

      const body = req.json as Record<string, unknown>;
      expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'Hello!' }] }]);
      expect(body.system_instruction).toEqual({ parts: [{ text: 'Be helpful.' }] });
      expect(body.generationConfig).toEqual({
        temperature: 0.7,
        topP: 0.8,
        maxOutputTokens: 100,
      });

      expect(result.provider).toBe('vertex');
      expect(result.choices[0]!.message.content).toBe('Test response');
      expect(result.choices[0]!.finishReason).toBe('stop');
      expect(result.usage).toEqual({
        promptTokens: 5,
        completionTokens: 10,
        totalTokens: 15,
      });
    });

    test('finish reason mapping', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            candidates: [
              { content: { parts: [{ text: 'x' }] }, finishReason: 'MAX_TOKENS' },
            ],
          }),
        ),
      );
      const result = await model().chatComplete([{ role: 'user', content: 'Hi' }]);
      expect(result.choices[0]!.finishReason).toBe('length');
    });

    test('raises normalized error on API failure', async () => {
      mock = mockFetch(() => jsonResponse({ error: { message: 'Permission denied' } }, 403));
      await expect(model().chatComplete([{ role: 'user', content: 'Hi' }])).rejects.toThrow(
        'Vertex AI API error: Permission denied',
      );
    });

    test('raises with raw body when error is not JSON', async () => {
      mock = mockFetch(() => errorResponse(500, 'oops'));
      await expect(model().chatComplete([{ role: 'user', content: 'Hi' }])).rejects.toThrow(
        'Vertex AI API error: HTTP 500: oops',
      );
    });
  });

  describe('tools', () => {
    test('converts tools and tool choice', async () => {
      mock = mockFetch(() => jsonResponse(toolCallResponse()));
      const m = model();
      const msgs = [{ role: 'user', content: 'Hi' }];

      await m.chatComplete(msgs, { tools: sampleTools, toolChoice: 'required' });
      await m.chatComplete(msgs, {
        tools: sampleTools,
        toolChoice: { type: 'function', function: { name: 'get_weather' } },
      });

      const first = mock.requests[0]!.json as Record<string, unknown>;
      const declarations = (first.tools as Array<Record<string, unknown>>)[0]!
        .function_declarations as Array<Record<string, unknown>>;
      expect(declarations[0]!.name).toBe('get_weather');
      expect(first.tool_config).toEqual({ function_calling_config: { mode: 'ANY' } });

      const second = mock.requests[1]!.json as Record<string, unknown>;
      expect(second.tool_config).toEqual({
        function_calling_config: { mode: 'ANY', allowed_function_names: ['get_weather'] },
      });
    });

    test('normalizes functionCall response with generated tool call id', async () => {
      mock = mockFetch(() => jsonResponse(toolCallResponse()));
      const result = await model().chatComplete([{ role: 'user', content: 'Weather?' }], {
        tools: sampleTools,
      });

      const toolCalls = result.choices[0]!.message.toolCalls!;
      expect(toolCalls).toHaveLength(1);
      expect(toolCalls[0]!.id).toMatch(/^call_[0-9a-f]{12}$/);
      expect(JSON.parse(toolCalls[0]!.function.arguments)).toEqual({ location: 'Tokyo' });
      expect(result.choices[0]!.finishReason).toBe('tool_calls');
    });

    test('tool result and assistant tool call message formatting', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model().chatComplete([
        {
          role: 'assistant',
          content: 'Checking',
          toolCalls: [
            {
              id: 'call_abc',
              type: 'function',
              function: { name: 'get_weather', arguments: '{"location": "Tokyo"}' },
            },
          ],
        },
        { role: 'tool', toolCallId: 'call_abc', content: '{"temp": 22}' },
      ]);

      const body = mock.requests[0]!.json as { contents: Array<Record<string, unknown>> };
      expect(body.contents[0]).toEqual({
        role: 'model',
        parts: [
          { text: 'Checking' },
          { functionCall: { name: 'get_weather', args: { location: 'Tokyo' } } },
        ],
      });
      expect(body.contents[1]).toEqual({
        role: 'user',
        parts: [{ functionResponse: { name: 'call_abc', response: { temp: 22 } } }],
      });
    });

    test('validateToolCalls throws for invalid arguments', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            candidates: [
              {
                content: {
                  parts: [{ functionCall: { name: 'get_weather', args: { unit: 'kelvin' } } }],
                },
                finishReason: 'STOP',
              },
            ],
          }),
        ),
      );
      await expect(
        model().chatComplete([{ role: 'user', content: 'Weather?' }], {
          tools: sampleTools,
          validateToolCalls: true,
        }),
      ).rejects.toThrow(ToolCallValidationError);
    });
  });

  describe('streaming', () => {
    test('yields the full response as a single chunk (simulated streaming)', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));

      const chunks = [];
      for await (const chunk of model().chatCompleteStream([
        { role: 'user', content: 'Hi' },
      ])) {
        chunks.push(chunk);
      }

      // Uses the non-streaming endpoint, like the Python provider.
      expect(mock.requests[0]!.url).toContain(':generateContent');
      expect(chunks).toHaveLength(1);
      expect(chunks[0]!.choices[0]!.delta.content).toBe('Test response');
      expect(chunks[0]!.choices[0]!.finishReason).toBe('stop');
    });

    test('stream chunk with tool call maps finish reason', async () => {
      mock = mockFetch(() => jsonResponse(toolCallResponse()));
      const chunks = [];
      for await (const chunk of model().chatCompleteStream([
        { role: 'user', content: 'Hi' },
      ])) {
        chunks.push(chunk);
      }
      expect(chunks[0]!.choices[0]!.delta.toolCalls).toHaveLength(1);
      expect(chunks[0]!.choices[0]!.finishReason).toBe('tool_calls');
    });
  });

  describe('listModels', () => {
    test('returns the static Vertex model list', async () => {
      const models = await model().listModels();
      expect(models.map((m) => m.id)).toEqual([
        'gemini-2.0-flash',
        'gemini-1.5-pro',
        'gemini-1.5-flash',
        'gemini-pro',
      ]);
      expect(models[0]!.ownedBy).toBe('Google');
    });
  });

  describe('gcp auth', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

    let dir: string;
    let credsPath: string;

    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'esperanto-gcp-'));
      credsPath = join(dir, 'sa.json');
      writeFileSync(
        credsPath,
        JSON.stringify({
          type: 'service_account',
          client_email: 'svc@test-project.iam.gserviceaccount.com',
          private_key: privatePem,
          token_uri: 'https://oauth2.example.com/token',
        }),
      );
    });

    afterEach(() => {
      rmSync(dir, { recursive: true, force: true });
    });

    test('loadServiceAccount rejects invalid files', () => {
      const badPath = join(dir, 'bad.json');
      writeFileSync(badPath, '{"type": "service_account"}');
      expect(() => loadServiceAccount(badPath)).toThrow(/client_email/);
      expect(() => loadServiceAccount(join(dir, 'missing.json'))).toThrow(
        /Failed to load service account/,
      );
    });

    test('createSignedJwt produces a valid RS256 JWT', () => {
      const creds = loadServiceAccount(credsPath);
      const jwt = createSignedJwt(creds, 1700000000);
      const [header, claims, signature] = jwt.split('.');

      expect(JSON.parse(Buffer.from(header!, 'base64url').toString())).toEqual({
        alg: 'RS256',
        typ: 'JWT',
      });
      const parsedClaims = JSON.parse(Buffer.from(claims!, 'base64url').toString());
      expect(parsedClaims.iss).toBe('svc@test-project.iam.gserviceaccount.com');
      expect(parsedClaims.aud).toBe('https://oauth2.example.com/token');
      expect(parsedClaims.scope).toBe('https://www.googleapis.com/auth/cloud-platform');
      expect(parsedClaims.exp - parsedClaims.iat).toBe(3600);

      const verifier = createVerify('RSA-SHA256');
      verifier.update(`${header}.${claims}`);
      expect(verifier.verify(publicKey, Buffer.from(signature!, 'base64url'))).toBe(true);
    });

    test('service-account flow exchanges JWT and caches the token', async () => {
      mock = mockFetch((url) => {
        if (url === 'https://oauth2.example.com/token') {
          return jsonResponse({ access_token: 'exchanged-token', expires_in: 3600 });
        }
        return jsonResponse(chatResponse());
      });

      const auth = new GcpAuth({ credentialsFile: credsPath });
      expect(await auth.getAccessToken()).toBe('exchanged-token');
      expect(await auth.getAccessToken()).toBe('exchanged-token');
      // Second call served from cache: only one token exchange request.
      expect(mock.requests.filter((r) => r.url.includes('oauth2'))).toHaveLength(1);
      expect(mock.requests[0]!.body).toContain(
        'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer',
      );
    });

    test('vertex uses GOOGLE_APPLICATION_CREDENTIALS for authentication', async () => {
      process.env.GOOGLE_APPLICATION_CREDENTIALS = credsPath;
      mock = mockFetch((url) => {
        if (url === 'https://oauth2.example.com/token') {
          return jsonResponse({ access_token: 'sa-token', expires_in: 3600 });
        }
        return jsonResponse(chatResponse());
      });

      const m = new VertexLanguageModel(undefined, { projectId: 'test-project' });
      const result = await m.chatComplete([{ role: 'user', content: 'Hi' }]);

      expect(result.choices[0]!.message.content).toBe('Test response');
      const vertexRequest = mock.requests.find((r) => r.url.includes('aiplatform'))!;
      expect(vertexRequest.headers.authorization).toBe('Bearer sa-token');
    });

    test('static access token skips credential exchange', async () => {
      const auth = new GcpAuth({ accessToken: 'static', credentialsFile: credsPath });
      expect(await auth.getAccessToken()).toBe('static');
    });

    test('token exchange failure raises a helpful error', async () => {
      mock = mockFetch(() => errorResponse(401, 'bad grant'));
      const auth = new GcpAuth({ credentialsFile: credsPath });
      await expect(auth.getAccessToken()).rejects.toThrow(
        /Failed to exchange JWT for access token \(401\)/,
      );
    });
  });
});
