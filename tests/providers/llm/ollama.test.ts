import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { OllamaLanguageModel } from '../../../src/providers/llm/ollama.js';
import { ToolCallValidationError } from '../../../src/types/exceptions.js';
import type { Tool } from '../../../src/types/tools.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  ndjsonResponse,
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
        properties: { location: { type: 'string' } },
        required: ['location'],
      },
    },
  },
];

function chatResponse(overrides: Record<string, unknown> = {}) {
  return {
    model: 'gemma2',
    created_at: '2024-01-01T00:00:00Z',
    message: { role: 'assistant', content: 'Test response' },
    done: true,
    prompt_eval_count: 10,
    eval_count: 20,
    ...overrides,
  };
}

const ENV_KEYS = ['OLLAMA_BASE_URL', 'OLLAMA_API_BASE'] as const;

describe('OllamaLanguageModel', () => {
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

  const model = (config: Record<string, unknown> = {}, name = 'gemma2') =>
    new OllamaLanguageModel(name, config);

  describe('initialization', () => {
    test('provider name and default model', () => {
      const m = new OllamaLanguageModel();
      expect(m.provider).toBe('ollama');
      expect(m.getModelName()).toBe('gemma2');
    });

    test('default base URL requires no api key', () => {
      const m = new OllamaLanguageModel();
      expect(m.baseUrl).toBe('http://localhost:11434');
      expect(m.apiKey).toBeUndefined();
    });

    test('base URL from config and env, trailing slashes stripped', () => {
      expect(model({ baseUrl: 'http://custom:11434///' }).baseUrl).toBe('http://custom:11434');

      process.env.OLLAMA_BASE_URL = 'http://env-host:11434/';
      expect(model().baseUrl).toBe('http://env-host:11434');
      delete process.env.OLLAMA_BASE_URL;

      process.env.OLLAMA_API_BASE = 'http://api-base:11434';
      expect(model().baseUrl).toBe('http://api-base:11434');
    });
  });

  describe('chatComplete', () => {
    test('sends payload to /api/chat and normalizes response', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      const m = model({ maxTokens: 100, temperature: 0.7, topP: 0.9 });

      const result = await m.chatComplete([{ role: 'user', content: 'Hello!' }]);

      const req = mock.requests[0]!;
      expect(req.url).toBe('http://localhost:11434/api/chat');

      const body = req.json as Record<string, unknown>;
      expect(body.model).toBe('gemma2');
      expect(body.stream).toBe(false);
      expect(body.messages).toEqual([{ role: 'user', content: 'Hello!' }]);
      expect(body.options).toEqual({
        temperature: 0.7,
        top_p: 0.9,
        num_predict: 100,
        num_ctx: 8192,
      });

      expect(result.provider).toBe('ollama');
      expect(result.model).toBe('gemma2');
      expect(result.choices[0]!.message.content).toBe('Test response');
      expect(result.choices[0]!.finishReason).toBe('stop');
      expect(result.usage).toEqual({
        promptTokens: 10,
        completionTokens: 20,
        totalTokens: 30,
      });
    });

    test('default num_ctx is 8192 and can be overridden via config', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));

      await model({ numCtx: 4096 }).chatComplete([{ role: 'user', content: 'Hi' }]);
      let body = mock.requests[0]!.json as { options: Record<string, unknown> };
      expect(body.options.num_ctx).toBe(4096);

      await model({ num_ctx: 2048 }).chatComplete([{ role: 'user', content: 'Hi' }]);
      body = mock.requests[1]!.json as { options: Record<string, unknown> };
      expect(body.options.num_ctx).toBe(2048);
    });

    test('keep_alive is only sent when configured (zero allowed)', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));

      await model().chatComplete([{ role: 'user', content: 'Hi' }]);
      expect((mock.requests[0]!.json as Record<string, unknown>).keep_alive).toBeUndefined();

      await model({ keepAlive: '10m' }).chatComplete([{ role: 'user', content: 'Hi' }]);
      expect((mock.requests[1]!.json as Record<string, unknown>).keep_alive).toBe('10m');

      await model({ keep_alive: 0 }).chatComplete([{ role: 'user', content: 'Hi' }]);
      expect((mock.requests[2]!.json as Record<string, unknown>).keep_alive).toBe(0);
    });

    test('structured json sets format', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model({ structured: { type: 'json' } }).chatComplete([
        { role: 'user', content: 'Hi' },
      ]);
      expect((mock.requests[0]!.json as Record<string, unknown>).format).toBe('json');
    });

    test('per-call overrides for maxTokens, temperature and topP', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model({ maxTokens: 100, temperature: 0.3, topP: 0.5 }).chatComplete(
        [{ role: 'user', content: 'Hi' }],
        { maxTokens: 512, temperature: 0.9, topP: 0.99 },
      );

      const body = mock.requests[0]!.json as { options: Record<string, unknown> };
      expect(body.options.num_predict).toBe(512);
      expect(body.options.temperature).toBe(0.9);
      expect(body.options.top_p).toBe(0.99);
    });

    test('validates messages', async () => {
      const m = model();
      await expect(m.chatComplete([])).rejects.toThrow('Messages cannot be empty');
      await expect(
        m.chatComplete([{ role: 'wizard', content: 'Hi' }]),
      ).rejects.toThrow('Invalid role in message');
      await expect(
        m.chatComplete([{ role: '' as string, content: 'Hi' }]),
      ).rejects.toThrow('Missing role in message');
      await expect(m.chatComplete([{ role: 'user' }])).rejects.toThrow(
        'Missing content in message',
      );
      // Assistant and tool messages may omit content.
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await m.chatComplete([
        { role: 'assistant', toolCalls: [] },
        { role: 'tool', toolCallId: 'x' },
        { role: 'user', content: 'Hi' },
      ]);
      expect(mock.requests).toHaveLength(1);
    });

    test('raises normalized error on API failure', async () => {
      mock = mockFetch(() => jsonResponse({ error: 'model not found' }, 404));
      await expect(model().chatComplete([{ role: 'user', content: 'Hi' }])).rejects.toThrow(
        'Ollama API error: model not found',
      );
    });

    test('raises with raw body when error is not JSON', async () => {
      mock = mockFetch(() => errorResponse(500, 'oops'));
      await expect(model().chatComplete([{ role: 'user', content: 'Hi' }])).rejects.toThrow(
        'Ollama API error: HTTP 500: oops',
      );
    });
  });

  describe('tools', () => {
    test('converts tools to Ollama (OpenAI-style) format', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model().chatComplete([{ role: 'user', content: 'Weather?' }], {
        tools: sampleTools,
      });

      const body = mock.requests[0]!.json as { tools: Array<Record<string, unknown>> };
      expect(body.tools).toEqual([
        {
          type: 'function',
          function: {
            name: 'get_weather',
            description: 'Get the current weather for a location',
            parameters: sampleTools[0]!.function.parameters,
          },
        },
      ]);
    });

    test('normalizes tool call response with generated ids', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [
                { function: { name: 'get_weather', arguments: { location: 'Tokyo' } } },
              ],
            },
          }),
        ),
      );
      const result = await model().chatComplete([{ role: 'user', content: 'Weather?' }], {
        tools: sampleTools,
      });

      const toolCalls = result.choices[0]!.message.toolCalls!;
      expect(toolCalls).toHaveLength(1);
      expect(toolCalls[0]!.id).toMatch(/^call_[0-9a-f]{12}$/);
      expect(toolCalls[0]!.type).toBe('function');
      expect(JSON.parse(toolCalls[0]!.function.arguments)).toEqual({ location: 'Tokyo' });
      expect(result.choices[0]!.finishReason).toBe('tool_calls');
    });

    test('converts assistant toolCalls and tool results for the wire', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model().chatComplete([
        { role: 'user', content: 'Weather in Tokyo?' },
        {
          role: 'assistant',
          content: '',
          toolCalls: [
            {
              id: 'call_1',
              type: 'function',
              function: { name: 'get_weather', arguments: '{"location": "Tokyo"}' },
            },
          ],
        },
        { role: 'tool', toolCallId: 'call_1', content: '{"temp": 22}' },
      ]);

      const body = mock.requests[0]!.json as { messages: Array<Record<string, unknown>> };
      expect(body.messages[1]).toEqual({
        role: 'assistant',
        content: '',
        tool_calls: [
          // Arguments are converted back to an object for Ollama.
          { function: { name: 'get_weather', arguments: { location: 'Tokyo' } } },
        ],
      });
      expect(body.messages[2]).toEqual({ role: 'tool', content: '{"temp": 22}' });
    });

    test('validateToolCalls passes and fails appropriately', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [
                { function: { name: 'get_weather', arguments: { location: 'Tokyo' } } },
              ],
            },
          }),
        ),
      );
      const good = await model().chatComplete([{ role: 'user', content: 'Weather?' }], {
        tools: sampleTools,
        validateToolCalls: true,
      });
      expect(good.choices[0]!.message.toolCalls).toHaveLength(1);

      mock.restore();
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{ function: { name: 'get_weather', arguments: {} } }],
            },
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

  describe('thinking models', () => {
    test('merges thinking into <think> tags with content', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            message: {
              role: 'assistant',
              content: 'The answer is 4.',
              thinking: 'The user wants 2+2. That is 4.',
            },
          }),
        ),
      );
      const result = await model({}, 'qwen3').chatComplete([
        { role: 'user', content: '2+2?' },
      ]);

      const message = result.choices[0]!.message;
      expect(message.content).toBe(
        '<think>The user wants 2+2. That is 4.</think>\n\nThe answer is 4.',
      );
      expect(message.thinking).toBe('The user wants 2+2. That is 4.');
      expect(message.cleanedContent).toBe('The answer is 4.');
    });

    test('thinking with empty content', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            message: { role: 'assistant', content: '', thinking: 'Still reasoning...' },
          }),
        ),
      );
      const result = await model({}, 'qwen3').chatComplete([{ role: 'user', content: 'Hi' }]);
      expect(result.choices[0]!.message.content).toBe('<think>Still reasoning...</think>');
      expect(result.choices[0]!.message.cleanedContent).toBe('');
    });

    test('no thinking field leaves content untouched', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      const result = await model().chatComplete([{ role: 'user', content: 'Hi' }]);
      expect(result.choices[0]!.message.content).toBe('Test response');
      expect(result.choices[0]!.message.thinking).toBeNull();
    });

    test('streaming chunks carry thinking deltas', async () => {
      mock = mockFetch(() =>
        ndjsonResponse([
          { model: 'qwen3', message: { role: 'assistant', content: '', thinking: 'Hmm' }, done: false },
          { model: 'qwen3', message: { role: 'assistant', content: 'Four.' }, done: true },
        ]),
      );

      const chunks = [];
      for await (const chunk of model({}, 'qwen3').chatCompleteStream([
        { role: 'user', content: '2+2?' },
      ])) {
        chunks.push(chunk);
      }

      expect(chunks).toHaveLength(2);
      expect(chunks[0]!.choices[0]!.delta.content).toBe('<think>Hmm</think>');
      expect(chunks[0]!.choices[0]!.finishReason).toBeNull();
      expect(chunks[1]!.choices[0]!.delta.content).toBe('Four.');
      expect(chunks[1]!.choices[0]!.finishReason).toBe('stop');
    });
  });

  describe('streaming', () => {
    test('streams NDJSON chunks with stream flag set', async () => {
      mock = mockFetch(() =>
        ndjsonResponse([
          { model: 'gemma2', message: { role: 'assistant', content: 'Hello' }, done: false },
          { model: 'gemma2', message: { role: 'assistant', content: ' world' }, done: false },
          { model: 'gemma2', message: { role: 'assistant', content: '' }, done: true },
        ]),
      );

      const chunks = [];
      for await (const chunk of model().chatCompleteStream([{ role: 'user', content: 'Hi' }])) {
        chunks.push(chunk);
      }

      const body = mock.requests[0]!.json as Record<string, unknown>;
      expect(body.stream).toBe(true);

      expect(chunks).toHaveLength(3);
      expect(chunks[0]!.choices[0]!.delta.content).toBe('Hello');
      expect(chunks[1]!.choices[0]!.delta.content).toBe(' world');
      expect(chunks[2]!.choices[0]!.finishReason).toBe('stop');
    });

    test('streaming tool call chunks carry indexes and tool_calls finish', async () => {
      mock = mockFetch(() =>
        ndjsonResponse([
          {
            model: 'gemma2',
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [
                { function: { name: 'get_weather', arguments: { location: 'Tokyo' } } },
              ],
            },
            done: true,
          },
        ]),
      );

      const chunks = [];
      for await (const chunk of model().chatCompleteStream([{ role: 'user', content: 'Hi' }], {
        tools: sampleTools,
      })) {
        chunks.push(chunk);
      }

      expect(chunks).toHaveLength(1);
      const toolCalls = chunks[0]!.choices[0]!.delta.toolCalls!;
      expect(toolCalls[0]!.index).toBe(0);
      expect(toolCalls[0]!.function.name).toBe('get_weather');
      expect(chunks[0]!.choices[0]!.finishReason).toBe('tool_calls');
    });
  });

  describe('listModels', () => {
    test('lists models from /api/tags', async () => {
      mock = mockFetch(() =>
        jsonResponse({ models: [{ name: 'gemma2:latest' }, { name: 'qwen3:8b' }] }),
      );
      const models = await model().listModels();
      expect(mock.requests[0]!.url).toBe('http://localhost:11434/api/tags');
      expect(models).toEqual([
        { id: 'gemma2:latest', ownedBy: 'Ollama', contextWindow: 32768 },
        { id: 'qwen3:8b', ownedBy: 'Ollama', contextWindow: 32768 },
      ]);
    });

    test('propagates API errors', async () => {
      mock = mockFetch(() => jsonResponse({ error: 'server down' }, 500));
      await expect(model().listModels()).rejects.toThrow('Ollama API error: server down');
    });
  });
});
