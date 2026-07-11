import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { GoogleLanguageModel } from '../../../src/providers/llm/google.js';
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
        properties: {
          location: { type: 'string' },
          unit: { type: 'string', enum: ['celsius', 'fahrenheit'] },
        },
        required: ['location'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_time',
      description: 'Get the current time',
      parameters: { type: 'object', properties: {} },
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

const ENV_KEYS = ['GOOGLE_API_KEY', 'GEMINI_API_KEY', 'GEMINI_API_BASE_URL'] as const;

describe('GoogleLanguageModel', () => {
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
    new GoogleLanguageModel(name, { apiKey: 'test-key', ...config });

  describe('initialization', () => {
    test('provider name and default model', () => {
      const m = model();
      expect(m.provider).toBe('google');
      expect(m.getModelName()).toBe('gemini-2.0-flash');
    });

    test('uses GOOGLE_API_KEY from environment', () => {
      process.env.GOOGLE_API_KEY = 'g-key';
      expect(new GoogleLanguageModel().apiKey).toBe('g-key');
    });

    test('falls back to GEMINI_API_KEY', () => {
      process.env.GEMINI_API_KEY = 'gm-key';
      expect(new GoogleLanguageModel().apiKey).toBe('gm-key');
    });

    test('throws without api key', () => {
      expect(() => new GoogleLanguageModel()).toThrow(/GOOGLE_API_KEY/);
    });

    test('base url appends v1beta and honors GEMINI_API_BASE_URL', () => {
      expect(model().baseUrl).toBe('https://generativelanguage.googleapis.com/v1beta');
      process.env.GEMINI_API_BASE_URL = 'https://proxy.example.com/';
      expect(model().baseUrl).toBe('https://proxy.example.com/v1beta');
    });
  });

  describe('chatComplete', () => {
    test('sends payload to generateContent and normalizes response', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      const m = model({ maxTokens: 100, temperature: 0.7, topP: 0.8 });

      const result = await m.chatComplete([
        { role: 'system', content: 'Be helpful.' },
        { role: 'user', content: 'Hello!' },
      ]);

      const req = mock.requests[0]!;
      expect(req.url).toBe(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=test-key',
      );

      const body = req.json as Record<string, unknown>;
      expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'Hello!' }] }]);
      expect(body.system_instruction).toEqual({ parts: [{ text: 'Be helpful.' }] });
      expect(body.generationConfig).toEqual({
        temperature: 0.7,
        topP: 0.8,
        maxOutputTokens: 100,
      });

      expect(result.provider).toBe('google');
      expect(result.choices[0]!.message.content).toBe('Test response');
      expect(result.choices[0]!.finishReason).toBe('stop');
      expect(result.usage).toEqual({
        promptTokens: 5,
        completionTokens: 10,
        totalTokens: 15,
      });
    });

    test('assistant messages map to model role', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model().chatComplete([
        { role: 'user', content: 'Hi' },
        { role: 'assistant', content: 'Hello!' },
        { role: 'user', content: 'Bye' },
      ]);
      const body = mock.requests[0]!.json as { contents: Array<Record<string, unknown>> };
      expect(body.contents[1]).toEqual({ role: 'model', parts: [{ text: 'Hello!' }] });
    });

    test('structured json sets responseMimeType', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model({ structured: { type: 'json' } }).chatComplete([
        { role: 'user', content: 'Hi' },
      ]);
      const body = mock.requests[0]!.json as { generationConfig: Record<string, unknown> };
      expect(body.generationConfig.responseMimeType).toBe('application/json');
    });

    test('finish reason mapping', async () => {
      const cases: Array<[string, string]> = [
        ['STOP', 'stop'],
        ['MAX_TOKENS', 'length'],
        ['SAFETY', 'stop'],
        ['RECITATION', 'stop'],
      ];
      for (const [google, expected] of cases) {
        mock?.restore();
        mock = mockFetch(() =>
          jsonResponse(
            chatResponse({
              candidates: [
                { content: { parts: [{ text: 'x' }] }, finishReason: google },
              ],
            }),
          ),
        );
        const result = await model().chatComplete([{ role: 'user', content: 'Hi' }]);
        expect(result.choices[0]!.finishReason).toBe(expected);
      }
    });

    test('raises normalized error on API failure', async () => {
      mock = mockFetch(() => jsonResponse({ error: { message: 'Bad key' } }, 400));
      await expect(model().chatComplete([{ role: 'user', content: 'Hi' }])).rejects.toThrow(
        'Google API error: Bad key',
      );
    });

    test('raises with raw body when error is not JSON', async () => {
      mock = mockFetch(() => errorResponse(500, 'oops'));
      await expect(model().chatComplete([{ role: 'user', content: 'Hi' }])).rejects.toThrow(
        'Google API error: HTTP 500: oops',
      );
    });
  });

  describe('tools', () => {
    test('converts tools to function_declarations format', async () => {
      mock = mockFetch(() => jsonResponse(toolCallResponse()));
      await model().chatComplete([{ role: 'user', content: 'Weather?' }], {
        tools: sampleTools,
      });

      const body = mock.requests[0]!.json as { tools: Array<Record<string, unknown>> };
      expect(body.tools).toHaveLength(1);
      const declarations = body.tools[0]!.function_declarations as Array<
        Record<string, unknown>
      >;
      expect(declarations).toHaveLength(2);
      expect(declarations[0]).toEqual({
        name: 'get_weather',
        description: 'Get the current weather for a location',
        parameters: sampleTools[0]!.function.parameters,
      });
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
      await m.chatComplete(msgs, { tools: sampleTools });

      const bodies = mock.requests.map((r) => r.json as Record<string, unknown>);
      expect(bodies[0]!.tool_config).toEqual({ function_calling_config: { mode: 'AUTO' } });
      expect(bodies[1]!.tool_config).toEqual({ function_calling_config: { mode: 'ANY' } });
      expect(bodies[2]!.tool_config).toEqual({ function_calling_config: { mode: 'NONE' } });
      expect(bodies[3]!.tool_config).toEqual({
        function_calling_config: { mode: 'ANY', allowed_function_names: ['get_weather'] },
      });
      expect(bodies[4]!.tool_config).toBeUndefined();
    });

    test('normalizes functionCall response with generated tool call id', async () => {
      mock = mockFetch(() => jsonResponse(toolCallResponse()));
      const result = await model().chatComplete([{ role: 'user', content: 'Weather?' }], {
        tools: sampleTools,
      });

      const toolCalls = result.choices[0]!.message.toolCalls!;
      expect(toolCalls).toHaveLength(1);
      expect(toolCalls[0]!.id).toMatch(/^call_[0-9a-f]{12}$/);
      expect(toolCalls[0]!.function.name).toBe('get_weather');
      expect(JSON.parse(toolCalls[0]!.function.arguments)).toEqual({ location: 'Tokyo' });
      expect(result.choices[0]!.finishReason).toBe('tool_calls');
    });

    test('normalizes mixed text and functionCall parts', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            candidates: [
              {
                content: {
                  parts: [
                    { text: 'Checking... ' },
                    { functionCall: { name: 'get_time', args: {} } },
                  ],
                },
                finishReason: 'STOP',
              },
            ],
          }),
        ),
      );
      const result = await model().chatComplete([{ role: 'user', content: 'Time?' }]);
      expect(result.choices[0]!.message.content).toBe('Checking... ');
      expect(result.choices[0]!.message.toolCalls).toHaveLength(1);
      expect(result.choices[0]!.finishReason).toBe('tool_calls');
    });

    test('tool result messages become functionResponse parts', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model().chatComplete([
        { role: 'user', content: 'Weather in Tokyo?' },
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
      expect(body.contents[1]).toEqual({
        role: 'model',
        parts: [
          { text: 'Checking' },
          { functionCall: { name: 'get_weather', args: { location: 'Tokyo' } } },
        ],
      });
      expect(body.contents[2]).toEqual({
        role: 'user',
        parts: [
          { functionResponse: { name: 'call_abc', response: { temp: 22 } } },
        ],
      });
    });

    test('non-JSON tool result content is wrapped in result object', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model().chatComplete([
        { role: 'tool', toolCallId: 'call_x', content: 'plain text' },
      ]);
      const body = mock.requests[0]!.json as { contents: Array<Record<string, unknown>> };
      const parts = body.contents[0]!.parts as Array<Record<string, unknown>>;
      expect((parts[0]!.functionResponse as Record<string, unknown>).response).toEqual({
        result: 'plain text',
      });
    });

    test('instance tools used when call has none', async () => {
      mock = mockFetch(() => jsonResponse(toolCallResponse()));
      await model({ tools: [sampleTools[0]!] }).chatComplete([
        { role: 'user', content: 'Hi' },
      ]);
      const body = mock.requests[0]!.json as { tools: Array<Record<string, unknown>> };
      const declarations = body.tools[0]!.function_declarations as Array<
        Record<string, unknown>
      >;
      expect(declarations[0]!.name).toBe('get_weather');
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
    test('streams text chunks via SSE endpoint', async () => {
      mock = mockFetch(() =>
        sseResponse([
          { candidates: [{ content: { parts: [{ text: 'Hello' }] } }] },
          { candidates: [{ content: { parts: [{ text: ' world' }] }, finishReason: 'STOP' }] },
        ]),
      );

      const chunks = [];
      for await (const chunk of model().chatCompleteStream([{ role: 'user', content: 'Hi' }])) {
        chunks.push(chunk);
      }

      expect(mock.requests[0]!.url).toContain(':streamGenerateContent?alt=sse&key=test-key');
      expect(chunks).toHaveLength(2);
      expect(chunks[0]!.choices[0]!.delta.content).toBe('Hello');
      expect(chunks[0]!.choices[0]!.finishReason).toBeNull();
      expect(chunks[1]!.choices[0]!.delta.content).toBe(' world');
      expect(chunks[1]!.choices[0]!.finishReason).toBe('stop');
    });

    test('streams tool call chunks', async () => {
      mock = mockFetch(() =>
        sseResponse([
          {
            candidates: [
              {
                content: {
                  parts: [{ functionCall: { name: 'get_weather', args: { location: 'Tokyo' } } }],
                },
                finishReason: 'STOP',
              },
            ],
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
      expect(toolCalls[0]!.function.name).toBe('get_weather');
      expect(toolCalls[0]!.index).toBe(0);
      expect(chunks[0]!.choices[0]!.finishReason).toBe('tool_calls');
    });

    test('skips chunks without candidates or parts', async () => {
      mock = mockFetch(() =>
        sseResponse([
          { usageMetadata: { totalTokenCount: 3 } },
          { candidates: [{ content: { parts: [{ text: 'ok' }] } }] },
        ]),
      );
      const chunks = [];
      for await (const chunk of model().chatCompleteStream([{ role: 'user', content: 'Hi' }])) {
        chunks.push(chunk);
      }
      expect(chunks).toHaveLength(1);
      expect(chunks[0]!.choices[0]!.delta.content).toBe('ok');
    });
  });

  describe('listModels', () => {
    test('lists models from the API', async () => {
      mock = mockFetch(() =>
        jsonResponse({
          models: [{ name: 'models/gemini-2.0-flash', inputTokenLimit: 1000000 }],
        }),
      );
      const models = await model().listModels();
      expect(models).toEqual([
        { id: 'gemini-2.0-flash', ownedBy: 'Google', contextWindow: 1000000 },
      ]);
      expect(mock.requests[0]!.url).toBe(
        'https://generativelanguage.googleapis.com/v1beta/models?key=test-key',
      );
    });

    test('falls back to known models on API failure', async () => {
      mock = mockFetch(() => errorResponse(500, 'down'));
      const models = await model().listModels();
      expect(models.map((m) => m.id)).toContain('gemini-2.0-flash');
    });
  });
});
