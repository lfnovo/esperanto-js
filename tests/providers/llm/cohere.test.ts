import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { CohereLanguageModel } from '../../../src/providers/llm/cohere.js';
import { ToolCallValidationError } from '../../../src/types/exceptions.js';
import type { Tool } from '../../../src/types/tools.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  sseResponse,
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
    id: 'res_123',
    message: {
      role: 'assistant',
      content: [{ type: 'text', text: 'Test response' }],
    },
    finish_reason: 'COMPLETE',
    usage: { tokens: { input_tokens: 10, output_tokens: 20 } },
    ...overrides,
  };
}

function toolCallResponse() {
  return chatResponse({
    message: {
      role: 'assistant',
      tool_plan: 'I will check the weather.',
      tool_calls: [
        {
          id: 'tc_1',
          type: 'function',
          function: { name: 'get_weather', arguments: '{"location": "Tokyo"}' },
        },
      ],
    },
    finish_reason: 'TOOL_CALL',
  });
}

describe('CohereLanguageModel', () => {
  let mock: FetchMock | null = null;
  let savedKey: string | undefined;

  beforeEach(() => {
    savedKey = process.env.COHERE_API_KEY;
    delete process.env.COHERE_API_KEY;
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    if (savedKey === undefined) delete process.env.COHERE_API_KEY;
    else process.env.COHERE_API_KEY = savedKey;
  });

  const model = (config: Record<string, unknown> = {}, name?: string) =>
    new CohereLanguageModel(name, { apiKey: 'test-key', ...config });

  describe('initialization', () => {
    test('provider name, default model and base url', () => {
      const m = model();
      expect(m.provider).toBe('cohere');
      expect(m.getModelName()).toBe('command-a-03-2025');
      expect(m.baseUrl).toBe('https://api.cohere.com');
    });

    test('uses api key from environment', () => {
      process.env.COHERE_API_KEY = 'env-key';
      expect(new CohereLanguageModel().apiKey).toBe('env-key');
    });

    test('throws without api key', () => {
      expect(() => new CohereLanguageModel()).toThrow(/COHERE_API_KEY/);
    });
  });

  describe('chatComplete', () => {
    test('sends bearer auth to /v2/chat and normalizes response', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      const result = await model().chatComplete([{ role: 'user', content: 'Hello!' }]);

      const req = mock.requests[0]!;
      expect(req.url).toBe('https://api.cohere.com/v2/chat');
      expect(req.headers.authorization).toBe('Bearer test-key');

      const body = req.json as Record<string, unknown>;
      expect(body.model).toBe('command-a-03-2025');
      expect(body.messages).toEqual([{ role: 'user', content: 'Hello!' }]);

      expect(result.id).toBe('res_123');
      expect(result.provider).toBe('cohere');
      expect(result.choices[0]!.message.content).toBe('Test response');
      expect(result.choices[0]!.finishReason).toBe('stop');
      expect(result.usage).toEqual({
        promptTokens: 10,
        completionTokens: 20,
        totalTokens: 30,
      });
    });

    test('payload uses p, not top_p', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model({ temperature: 0.7, topP: 0.85, maxTokens: 128 }).chatComplete([
        { role: 'user', content: 'Hi' },
      ]);

      const body = mock.requests[0]!.json as Record<string, unknown>;
      expect(body.p).toBe(0.85);
      expect(body.top_p).toBeUndefined();
      expect(body.temperature).toBe(0.7);
      expect(body.max_tokens).toBe(128);
    });

    test('documents and other Cohere fields pass through from config', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      const documents = [{ id: 'doc1', data: { text: 'Esperanto docs' } }];
      await model({ documents, citation_options: { mode: 'FAST' } }).chatComplete([
        { role: 'user', content: 'Hi' },
      ]);

      const body = mock.requests[0]!.json as Record<string, unknown>;
      expect(body.documents).toEqual(documents);
      expect(body.citation_options).toEqual({ mode: 'FAST' });
      expect(body.connectors).toBeUndefined();
    });

    test('structured json sets response_format', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model({ structured: { type: 'json' } }).chatComplete([
        { role: 'user', content: 'Hi' },
      ]);
      const body = mock.requests[0]!.json as Record<string, unknown>;
      expect(body.response_format).toEqual({ type: 'json_object' });
    });

    test('finish reason mapping', async () => {
      const cases: Array<[string, string]> = [
        ['COMPLETE', 'stop'],
        ['STOP_SEQUENCE', 'stop'],
        ['MAX_TOKENS', 'length'],
        ['TOOL_CALL', 'tool_calls'],
        ['WEIRD', 'weird'],
      ];
      for (const [cohere, expected] of cases) {
        mock?.restore();
        mock = mockFetch(() => jsonResponse(chatResponse({ finish_reason: cohere })));
        const result = await model().chatComplete([{ role: 'user', content: 'Hi' }]);
        expect(result.choices[0]!.finishReason).toBe(expected);
      }
    });

    test('raises normalized error on API failure', async () => {
      mock = mockFetch(() => jsonResponse({ message: 'invalid api token' }, 401));
      await expect(model().chatComplete([{ role: 'user', content: 'Hi' }])).rejects.toThrow(
        'Cohere API error: invalid api token',
      );
    });

    test('raises with raw body when error is not JSON', async () => {
      mock = mockFetch(() => errorResponse(500, 'oops'));
      await expect(model().chatComplete([{ role: 'user', content: 'Hi' }])).rejects.toThrow(
        'Cohere API error: HTTP 500: oops',
      );
    });
  });

  describe('tools', () => {
    test('converts tools to Cohere v2 (OpenAI-style) format', async () => {
      mock = mockFetch(() => jsonResponse(toolCallResponse()));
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

    test('tool choice conversions', async () => {
      mock = mockFetch(() => jsonResponse(toolCallResponse()));
      const m = model();
      const msgs = [{ role: 'user', content: 'Hi' }];

      await m.chatComplete(msgs, { tools: sampleTools, toolChoice: 'auto' });
      await m.chatComplete(msgs, { tools: sampleTools, toolChoice: 'required' });
      await m.chatComplete(msgs, { tools: sampleTools, toolChoice: 'none' });
      await m.chatComplete(msgs, {
        tools: sampleTools,
        toolChoice: { type: 'function', function: { name: 'get_weather' } },
      });

      const bodies = mock.requests.map((r) => r.json as Record<string, unknown>);
      expect(bodies[0]!.tool_choice).toBeUndefined();
      expect(bodies[1]!.tool_choice).toBe('REQUIRED');
      expect(bodies[2]!.tool_choice).toBe('NONE');
      expect(bodies[3]!.tool_choice).toBe('REQUIRED');
    });

    test('normalizes tool call response', async () => {
      mock = mockFetch(() => jsonResponse(toolCallResponse()));
      const result = await model().chatComplete([{ role: 'user', content: 'Weather?' }], {
        tools: sampleTools,
      });

      const toolCalls = result.choices[0]!.message.toolCalls!;
      expect(toolCalls).toHaveLength(1);
      expect(toolCalls[0]!.id).toBe('tc_1');
      expect(toolCalls[0]!.function.name).toBe('get_weather');
      expect(JSON.parse(toolCalls[0]!.function.arguments)).toEqual({ location: 'Tokyo' });
      expect(result.choices[0]!.finishReason).toBe('tool_calls');
    });

    test('stringifies non-string tool call arguments in responses', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            message: {
              role: 'assistant',
              tool_calls: [
                {
                  id: 'tc_2',
                  type: 'function',
                  function: { name: 'get_weather', arguments: { location: 'Osaka' } },
                },
              ],
            },
            finish_reason: 'TOOL_CALL',
          }),
        ),
      );
      const result = await model().chatComplete([{ role: 'user', content: 'Hi' }]);
      expect(result.choices[0]!.message.toolCalls![0]!.function.arguments).toBe(
        '{"location":"Osaka"}',
      );
    });

    test('tool message formatting (tool result + assistant tool_plan)', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model().chatComplete([
        { role: 'user', content: 'Weather in Tokyo?' },
        {
          role: 'assistant',
          content: 'Let me check the weather.',
          toolCalls: [
            {
              id: 'tc_1',
              type: 'function',
              function: { name: 'get_weather', arguments: '{"location": "Tokyo"}' },
            },
          ],
        },
        { role: 'tool', toolCallId: 'tc_1', content: '{"temp": 22}' },
      ]);

      const body = mock.requests[0]!.json as { messages: Array<Record<string, unknown>> };
      expect(body.messages[0]).toEqual({ role: 'user', content: 'Weather in Tokyo?' });
      expect(body.messages[1]).toEqual({
        role: 'assistant',
        tool_calls: [
          {
            id: 'tc_1',
            type: 'function',
            function: { name: 'get_weather', arguments: '{"location": "Tokyo"}' },
          },
        ],
        tool_plan: 'Let me check the weather.',
      });
      expect(body.messages[2]).toEqual({
        role: 'tool',
        tool_call_id: 'tc_1',
        content: '{"temp": 22}',
      });
    });

    test('validateToolCalls throws for invalid arguments', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            message: {
              role: 'assistant',
              tool_calls: [
                {
                  id: 'tc_bad',
                  type: 'function',
                  function: { name: 'get_weather', arguments: '{}' },
                },
              ],
            },
            finish_reason: 'TOOL_CALL',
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
    test('streams text deltas and finish reason', async () => {
      mock = mockFetch(() =>
        sseResponse([
          { type: 'message-start', delta: { message: { role: 'assistant' } } },
          { type: 'content-start', index: 0 },
          { type: 'content-delta', index: 0, delta: { message: { content: { text: 'Hello' } } } },
          { type: 'content-delta', index: 0, delta: { message: { content: { text: ' world' } } } },
          { type: 'content-end', index: 0 },
          { type: 'message-end', delta: { finish_reason: 'COMPLETE' } },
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

    test('streams tool call start and argument deltas', async () => {
      mock = mockFetch(() =>
        sseResponse([
          {
            type: 'tool-call-start',
            index: 1,
            delta: {
              message: {
                tool_calls: {
                  id: 'tc_s1',
                  type: 'function',
                  function: { name: 'get_weather', arguments: '' },
                },
              },
            },
          },
          {
            type: 'tool-call-delta',
            index: 1,
            delta: { message: { tool_calls: { function: { arguments: '{"location"' } } } },
          },
          { type: 'tool-call-end', index: 1 },
          { type: 'message-end', delta: { finish_reason: 'TOOL_CALL' } },
        ]),
      );

      const chunks = [];
      for await (const chunk of model().chatCompleteStream([{ role: 'user', content: 'Hi' }], {
        tools: sampleTools,
      })) {
        chunks.push(chunk);
      }

      expect(chunks).toHaveLength(3);
      const start = chunks[0]!.choices[0]!.delta.toolCalls![0]!;
      expect(start.id).toBe('tc_s1');
      expect(start.function.name).toBe('get_weather');
      expect(start.index).toBe(1);

      const delta = chunks[1]!.choices[0]!.delta.toolCalls![0]!;
      expect(delta.function.arguments).toBe('{"location"');

      expect(chunks[2]!.choices[0]!.finishReason).toBe('tool_calls');
    });
  });

  describe('listModels', () => {
    test('lists chat models from the API', async () => {
      mock = mockFetch(() =>
        jsonResponse({ models: [{ name: 'command-a-03-2025', context_length: 256000 }] }),
      );
      const models = await model().listModels();
      expect(mock.requests[0]!.url).toBe('https://api.cohere.com/v1/models?endpoint=chat');
      expect(models).toEqual([
        { id: 'command-a-03-2025', ownedBy: 'cohere', contextWindow: 256000, type: 'language' },
      ]);
    });

    test('falls back to default model on API failure', async () => {
      mock = mockFetch(() => errorResponse(500, 'down'));
      const models = await model().listModels();
      expect(models).toHaveLength(1);
      expect(models[0]!.id).toBe('command-a-03-2025');
    });
  });
});
