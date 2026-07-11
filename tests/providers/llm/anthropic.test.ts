import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { AnthropicLanguageModel } from '../../../src/providers/llm/anthropic.js';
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
          location: { type: 'string', description: 'City name' },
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
    id: 'msg_123',
    type: 'message',
    role: 'assistant',
    model: 'claude-3-7-sonnet-20250219',
    content: [{ type: 'text', text: 'Test response' }],
    stop_reason: 'end_turn',
    usage: { input_tokens: 10, output_tokens: 20 },
    ...overrides,
  };
}

function toolUseResponse() {
  return chatResponse({
    content: [
      {
        type: 'tool_use',
        id: 'toolu_123',
        name: 'get_weather',
        input: { location: 'Tokyo' },
      },
    ],
    stop_reason: 'tool_use',
  });
}

describe('AnthropicLanguageModel', () => {
  let mock: FetchMock | null = null;
  let savedKey: string | undefined;

  beforeEach(() => {
    savedKey = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    if (savedKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = savedKey;
  });

  const model = (config: Record<string, unknown> = {}, name?: string) =>
    new AnthropicLanguageModel(name, { apiKey: 'test-key', ...config });

  describe('initialization', () => {
    test('provider name and default model', () => {
      const m = model();
      expect(m.provider).toBe('anthropic');
      expect(m.getModelName()).toBe('claude-3-7-sonnet-20250219');
    });

    test('uses api key from config', () => {
      expect(model().apiKey).toBe('test-key');
    });

    test('uses api key from environment', () => {
      process.env.ANTHROPIC_API_KEY = 'env-key';
      const m = new AnthropicLanguageModel();
      expect(m.apiKey).toBe('env-key');
    });

    test('throws without api key', () => {
      expect(() => new AnthropicLanguageModel()).toThrow(/ANTHROPIC_API_KEY/);
    });

    test('default base URL with trailing slash normalization', () => {
      expect(model().baseUrl).toBe('https://api.anthropic.com/v1');
      expect(model({ baseUrl: 'https://custom.example.com/v1/' }).baseUrl).toBe(
        'https://custom.example.com/v1',
      );
    });
  });

  describe('chatComplete', () => {
    test('sends headers and payload, normalizes response', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      const m = model({ maxTokens: 100, temperature: 0.7 });

      const result = await m.chatComplete([
        { role: 'system', content: 'You are helpful.' },
        { role: 'user', content: 'Hello!' },
      ]);

      const req = mock.requests[0]!;
      expect(req.url).toBe('https://api.anthropic.com/v1/messages');
      expect(req.headers['x-api-key']).toBe('test-key');
      expect(req.headers['anthropic-version']).toBe('2023-06-01');

      const body = req.json as Record<string, unknown>;
      expect(body.model).toBe('claude-3-7-sonnet-20250219');
      expect(body.max_tokens).toBe(100);
      expect(body.temperature).toBe(0.7);
      expect(body.system).toBe('You are helpful.');
      expect(body.messages).toEqual([{ role: 'user', content: 'Hello!' }]);
      expect(body.stream).toBeUndefined();

      expect(result.id).toBe('msg_123');
      expect(result.provider).toBe('anthropic');
      expect(result.model).toBe('claude-3-7-sonnet-20250219');
      expect(result.choices[0]!.message.content).toBe('Test response');
      expect(result.choices[0]!.message.role).toBe('assistant');
      expect(result.choices[0]!.finishReason).toBe('stop');
      expect(result.usage).toEqual({
        promptTokens: 10,
        completionTokens: 20,
        totalTokens: 30,
      });
    });

    test('temperature takes precedence over top_p and is clamped', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      const m = model({ temperature: 1.7, topP: 0.5 });
      await m.chatComplete([{ role: 'user', content: 'Hi' }]);

      const body = mock.requests[0]!.json as Record<string, unknown>;
      expect(body.temperature).toBe(1.0);
      expect(body.top_p).toBeUndefined();
    });

    test('top_p used when temperature not set', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      const m = model({ topP: 0.5 });
      // Simulate constructing without temperature (Python: temperature=None).
      (m as unknown as { temperature: number | null }).temperature = null;
      await m.chatComplete([{ role: 'user', content: 'Hi' }]);

      const body = mock.requests[0]!.json as Record<string, unknown>;
      expect(body.temperature).toBeUndefined();
      expect(body.top_p).toBe(0.5);
    });

    test('per-call overrides for maxTokens and temperature', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      const m = model({ maxTokens: 100, temperature: 0.3 });
      await m.chatComplete([{ role: 'user', content: 'Hi' }], {
        maxTokens: 555,
        temperature: 0.9,
      });

      const body = mock.requests[0]!.json as Record<string, unknown>;
      expect(body.max_tokens).toBe(555);
      expect(body.temperature).toBe(0.9);
    });

    test('raises normalized error on API failure', async () => {
      mock = mockFetch(() =>
        jsonResponse({ error: { message: 'Invalid request' } }, 400),
      );
      await expect(model().chatComplete([{ role: 'user', content: 'Hi' }])).rejects.toThrow(
        'Anthropic API error: Invalid request',
      );
    });

    test('raises with raw body when error is not JSON', async () => {
      mock = mockFetch(() => errorResponse(500, 'kaboom'));
      await expect(model().chatComplete([{ role: 'user', content: 'Hi' }])).rejects.toThrow(
        'Anthropic API error: HTTP 500: kaboom',
      );
    });
  });

  describe('message preparation', () => {
    test('tool result messages become tool_result blocks', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model().chatComplete([
        { role: 'user', content: 'Weather in Tokyo?' },
        {
          role: 'assistant',
          content: 'Let me check.',
          toolCalls: [
            {
              id: 'toolu_123',
              type: 'function',
              function: { name: 'get_weather', arguments: '{"location": "Tokyo"}' },
            },
          ],
        },
        { role: 'tool', toolCallId: 'toolu_123', content: '{"temp": 22}' },
      ]);

      const body = mock.requests[0]!.json as { messages: Array<Record<string, unknown>> };
      expect(body.messages[0]).toEqual({ role: 'user', content: 'Weather in Tokyo?' });

      const assistant = body.messages[1]!;
      expect(assistant.role).toBe('assistant');
      expect(assistant.content).toEqual([
        { type: 'text', text: 'Let me check.' },
        {
          type: 'tool_use',
          id: 'toolu_123',
          name: 'get_weather',
          input: { location: 'Tokyo' },
        },
      ]);

      const toolResult = body.messages[2]!;
      expect(toolResult.role).toBe('user');
      expect(toolResult.content).toEqual([
        { type: 'tool_result', tool_use_id: 'toolu_123', content: '{"temp": 22}' },
      ]);
    });

    test('invalid tool call arguments JSON falls back to empty input', async () => {
      mock = mockFetch(() => jsonResponse(chatResponse()));
      await model().chatComplete([
        {
          role: 'assistant',
          toolCalls: [
            { id: 't1', type: 'function', function: { name: 'f', arguments: 'not json' } },
          ],
        },
      ]);

      const body = mock.requests[0]!.json as { messages: Array<Record<string, unknown>> };
      const content = body.messages[0]!.content as Array<Record<string, unknown>>;
      expect(content[0]!.input).toEqual({});
    });
  });

  describe('tools', () => {
    test('converts tools to Anthropic input_schema format', async () => {
      mock = mockFetch(() => jsonResponse(toolUseResponse()));
      await model().chatComplete([{ role: 'user', content: 'Weather?' }], {
        tools: sampleTools,
      });

      const body = mock.requests[0]!.json as { tools: Array<Record<string, unknown>> };
      expect(body.tools).toHaveLength(2);
      expect(body.tools[0]).toEqual({
        name: 'get_weather',
        description: 'Get the current weather for a location',
        input_schema: sampleTools[0]!.function.parameters,
      });
    });

    test('tool choice conversions', async () => {
      mock = mockFetch(() => jsonResponse(toolUseResponse()));
      const m = model();
      const msgs = [{ role: 'user', content: 'Hi' }];

      await m.chatComplete(msgs, { tools: sampleTools, toolChoice: 'auto' });
      await m.chatComplete(msgs, { tools: sampleTools, toolChoice: 'required' });
      await m.chatComplete(msgs, { tools: sampleTools, toolChoice: 'none' });
      await m.chatComplete(msgs, {
        tools: sampleTools,
        toolChoice: { type: 'function', function: { name: 'get_weather' } },
      });
      await m.chatComplete(msgs, { tools: sampleTools, parallelToolCalls: false });

      const bodies = mock.requests.map((r) => r.json as Record<string, unknown>);
      expect(bodies[0]!.tool_choice).toEqual({ type: 'auto' });
      expect(bodies[1]!.tool_choice).toEqual({ type: 'any' });
      expect(bodies[2]!.tool_choice).toBeUndefined();
      expect(bodies[3]!.tool_choice).toEqual({ type: 'tool', name: 'get_weather' });
      expect(bodies[4]!.tool_choice).toEqual({ disable_parallel_tool_use: true });
    });

    test('normalizes tool_use response into toolCalls', async () => {
      mock = mockFetch(() => jsonResponse(toolUseResponse()));
      const result = await model().chatComplete([{ role: 'user', content: 'Weather?' }], {
        tools: sampleTools,
      });

      const toolCalls = result.choices[0]!.message.toolCalls!;
      expect(toolCalls).toHaveLength(1);
      expect(toolCalls[0]!.id).toBe('toolu_123');
      expect(toolCalls[0]!.type).toBe('function');
      expect(toolCalls[0]!.function.name).toBe('get_weather');
      expect(JSON.parse(toolCalls[0]!.function.arguments)).toEqual({ location: 'Tokyo' });
      expect(result.choices[0]!.finishReason).toBe('tool_calls');
    });

    test('normalizes mixed text and tool_use content', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            content: [
              { type: 'text', text: 'Let me check. ' },
              { type: 'tool_use', id: 'toolu_9', name: 'get_time', input: {} },
            ],
            stop_reason: 'tool_use',
          }),
        ),
      );
      const result = await model().chatComplete([{ role: 'user', content: 'Time?' }]);
      expect(result.choices[0]!.message.content).toBe('Let me check. ');
      expect(result.choices[0]!.message.toolCalls).toHaveLength(1);
    });

    test('instance tools used when call has none; call tools override', async () => {
      mock = mockFetch(() => jsonResponse(toolUseResponse()));
      const m = model({ tools: [sampleTools[0]!] });

      await m.chatComplete([{ role: 'user', content: 'Hi' }]);
      let body = mock.requests[0]!.json as { tools: Array<Record<string, unknown>> };
      expect(body.tools).toHaveLength(1);
      expect(body.tools[0]!.name).toBe('get_weather');

      await m.chatComplete([{ role: 'user', content: 'Hi' }], { tools: [sampleTools[1]!] });
      body = mock.requests[1]!.json as { tools: Array<Record<string, unknown>> };
      expect(body.tools).toHaveLength(1);
      expect(body.tools[0]!.name).toBe('get_time');
    });

    test('validateToolCalls passes for valid arguments', async () => {
      mock = mockFetch(() => jsonResponse(toolUseResponse()));
      const result = await model().chatComplete([{ role: 'user', content: 'Weather?' }], {
        tools: sampleTools,
        validateToolCalls: true,
      });
      expect(result.choices[0]!.message.toolCalls).toHaveLength(1);
    });

    test('validateToolCalls throws for invalid arguments', async () => {
      mock = mockFetch(() =>
        jsonResponse(
          chatResponse({
            content: [
              { type: 'tool_use', id: 'toolu_bad', name: 'get_weather', input: { unit: 'kelvin' } },
            ],
            stop_reason: 'tool_use',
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
          { type: 'message_start', message: {} },
          { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hello' } },
          { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: ' world' } },
          { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
          { type: 'message_stop' },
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
            type: 'content_block_start',
            index: 1,
            content_block: { type: 'tool_use', id: 'toolu_s1', name: 'get_weather' },
          },
          {
            type: 'content_block_delta',
            index: 1,
            delta: { type: 'input_json_delta', partial_json: '{"location"' },
          },
          { type: 'message_delta', delta: { stop_reason: 'tool_use' } },
        ]),
      );

      const chunks = [];
      for await (const chunk of model().chatCompleteStream([{ role: 'user', content: 'Hi' }])) {
        chunks.push(chunk);
      }

      expect(chunks).toHaveLength(3);
      const start = chunks[0]!.choices[0]!.delta.toolCalls![0]!;
      expect(start.id).toBe('toolu_s1');
      expect(start.function.name).toBe('get_weather');
      expect(start.index).toBe(1);

      const delta = chunks[1]!.choices[0]!.delta.toolCalls![0]!;
      expect(delta.id).toBe('');
      expect(delta.function.arguments).toBe('{"location"');
      expect(delta.index).toBe(1);

      expect(chunks[2]!.choices[0]!.finishReason).toBe('tool_calls');
    });
  });

  describe('listModels', () => {
    test('lists models from the API', async () => {
      mock = mockFetch(() =>
        jsonResponse({ data: [{ id: 'claude-3-opus-20240229', max_tokens: 100000 }] }),
      );
      const models = await model().listModels();
      expect(models).toEqual([
        { id: 'claude-3-opus-20240229', ownedBy: 'Anthropic', contextWindow: 100000 },
      ]);
    });

    test('falls back to known models on API failure', async () => {
      mock = mockFetch(() => errorResponse(500, 'down'));
      const models = await model().listModels();
      expect(models.length).toBeGreaterThan(0);
      expect(models[0]!.ownedBy).toBe('Anthropic');
      expect(models.map((m) => m.id)).toContain('claude-3-7-sonnet-20250219');
    });
  });
});
