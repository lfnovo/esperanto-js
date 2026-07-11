import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { OpenAILanguageModel } from '../../../src/providers/llm/openai.js';
import { ToolCallValidationError } from '../../../src/types/exceptions.js';
import type { Tool } from '../../../src/types/tools.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  sseResponse,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['OPENAI_API_KEY', 'OPENAI_BASE_URL'];
let savedEnv: Record<string, string | undefined>;
let mock: FetchMock | null = null;

beforeEach(() => {
  savedEnv = {};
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

const completionResponse = {
  id: 'chatcmpl-123',
  object: 'chat.completion',
  created: 1677858242,
  model: 'gpt-4',
  usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
  choices: [
    {
      index: 0,
      message: { role: 'assistant', content: 'Test response' },
      finish_reason: 'stop',
    },
  ],
};

const toolCallResponse = {
  id: 'chatcmpl-tool',
  created: 1677858242,
  model: 'gpt-4',
  usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
  choices: [
    {
      index: 0,
      message: {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: 'call_abc123',
            type: 'function',
            function: { name: 'get_weather', arguments: '{"location": "Tokyo"}' },
          },
        ],
      },
      finish_reason: 'tool_calls',
    },
  ],
};

const sampleTools: Tool[] = [
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Get weather for a location',
      parameters: {
        type: 'object',
        properties: { location: { type: 'string' } },
        required: ['location'],
      },
    },
  },
];

function makeModel(modelName = 'gpt-4', config: Record<string, unknown> = {}) {
  return new OpenAILanguageModel(modelName, { apiKey: 'test-key', ...config });
}

describe('OpenAILanguageModel', () => {
  test('provider name and default model', () => {
    const model = makeModel();
    expect(model.provider).toBe('openai');
    expect(new OpenAILanguageModel(undefined, { apiKey: 'k' }).getModelName()).toBe('gpt-4o-mini');
  });

  test('initialization with api key from config', () => {
    const model = makeModel();
    expect(model.apiKey).toBe('test-key');
    expect(model.baseUrl).toBe('https://api.openai.com/v1');
  });

  test('initialization with env var', () => {
    process.env.OPENAI_API_KEY = 'env-key';
    process.env.OPENAI_BASE_URL = 'https://custom.openai.example/v1/';
    const model = new OpenAILanguageModel('gpt-4');
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://custom.openai.example/v1');
  });

  test('initialization without api key throws', () => {
    expect(() => new OpenAILanguageModel('gpt-4')).toThrow('OpenAI API key not found');
  });

  test('chatComplete sends payload and normalizes response', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel();
    const result = await model.chatComplete([{ role: 'user', content: 'Hello!' }]);

    const req = mock.requests[0]!;
    expect(req.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(req.method).toBe('POST');
    expect(req.headers.authorization).toBe('Bearer test-key');
    expect(req.headers['content-type']).toBe('application/json');
    const payload = req.json as Record<string, unknown>;
    expect(payload.model).toBe('gpt-4');
    expect(payload.messages).toEqual([{ role: 'user', content: 'Hello!' }]);
    expect(payload.stream).toBe(false);
    expect(payload.max_tokens).toBe(850);
    expect(payload.temperature).toBe(1.0);
    expect(payload.top_p).toBe(0.9);

    expect(result.id).toBe('chatcmpl-123');
    expect(result.provider).toBe('openai');
    expect(result.model).toBe('gpt-4');
    expect(result.created).toBe(1677858242);
    expect(result.content).toBe('Test response');
    expect(result.choices[0]!.finishReason).toBe('stop');
    expect(result.choices[0]!.message.role).toBe('assistant');
    expect(result.usage).toEqual({ promptTokens: 10, completionTokens: 20, totalTokens: 30 });
  });

  test('organization header is sent when configured', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('gpt-4', { organization: 'org-1' });
    await model.chatComplete([{ role: 'user', content: 'hi' }]);
    expect(mock.requests[0]!.headers['openai-organization']).toBe('org-1');
  });

  test('camelCase tool messages are converted to wire format', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel();
    await model.chatComplete([
      { role: 'user', content: 'weather?' },
      {
        role: 'assistant',
        content: null,
        toolCalls: [
          {
            id: 'call_1',
            type: 'function',
            function: { name: 'get_weather', arguments: '{"location": "Tokyo"}' },
          },
        ],
      },
      { role: 'tool', content: 'sunny', toolCallId: 'call_1' },
    ]);
    const messages = (mock.requests[0]!.json as { messages: Record<string, unknown>[] }).messages;
    expect(messages[1]!.tool_calls).toEqual([
      {
        id: 'call_1',
        type: 'function',
        function: { name: 'get_weather', arguments: '{"location": "Tokyo"}' },
      },
    ]);
    expect(messages[2]).toEqual({ role: 'tool', content: 'sunny', tool_call_id: 'call_1' });
  });

  test('per-call overrides for maxTokens, temperature and topP', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel();
    await model.chatComplete([{ role: 'user', content: 'hi' }], {
      maxTokens: 100,
      temperature: 0.2,
      topP: 0.5,
    });
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.max_tokens).toBe(100);
    expect(payload.temperature).toBe(0.2);
    expect(payload.top_p).toBe(0.5);
  });

  test('structured json output sets response_format', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('gpt-4', { structured: { type: 'json' } });
    await model.chatComplete([{ role: 'user', content: 'hi' }]);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.response_format).toEqual({ type: 'json_object' });
  });

  test('o1 models: system messages become user, max_completion_tokens used', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('o1-preview');
    await model.chatComplete(
      [
        { role: 'system', content: 'You are helpful' },
        { role: 'user', content: 'hi' },
      ],
      { maxTokens: 500 },
    );
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    const messages = payload.messages as Record<string, unknown>[];
    expect(messages[0]!.role).toBe('user');
    expect(payload.max_completion_tokens).toBe(500);
    expect(payload.max_tokens).toBeUndefined();
    expect(payload.temperature).toBeUndefined();
    expect(payload.top_p).toBeUndefined();
  });

  test('reasoning model default max_tokens (850) is skipped', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('gpt-5-turbo');
    await model.chatComplete([{ role: 'user', content: 'hi' }]);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.max_completion_tokens).toBeUndefined();
    expect(payload.max_tokens).toBeUndefined();
  });

  test('reasoning model per-call maxTokens 850 is honored', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('o3-mini');
    await model.chatComplete([{ role: 'user', content: 'hi' }], { maxTokens: 850 });
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.max_completion_tokens).toBe(850);
  });

  test('non-reasoning model keeps default max_tokens', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('gpt-4o');
    await model.chatComplete([{ role: 'user', content: 'hi' }]);
    expect((mock.requests[0]!.json as Record<string, unknown>).max_tokens).toBe(850);
  });

  test('tools are sent in payload with tool_choice and parallel_tool_calls', async () => {
    mock = mockFetch(() => jsonResponse(toolCallResponse));
    const model = makeModel();
    await model.chatComplete([{ role: 'user', content: 'weather?' }], {
      tools: sampleTools,
      toolChoice: 'auto',
      parallelToolCalls: false,
    });
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.tools).toEqual([
      {
        type: 'function',
        function: {
          name: 'get_weather',
          description: 'Get weather for a location',
          parameters: sampleTools[0]!.function.parameters,
        },
      },
    ]);
    expect(payload.tool_choice).toBe('auto');
    expect(payload.parallel_tool_calls).toBe(false);
  });

  test('tool strict flag is included when set', async () => {
    mock = mockFetch(() => jsonResponse(toolCallResponse));
    const model = makeModel();
    const strictTool: Tool = {
      type: 'function',
      function: { ...sampleTools[0]!.function, strict: true },
    };
    await model.chatComplete([{ role: 'user', content: 'hi' }], { tools: [strictTool] });
    const tools = (mock.requests[0]!.json as { tools: Record<string, unknown>[] }).tools;
    expect((tools[0]!.function as Record<string, unknown>).strict).toBe(true);
  });

  test('instance tools are used when no call tools given', async () => {
    mock = mockFetch(() => jsonResponse(toolCallResponse));
    const model = makeModel('gpt-4', { tools: sampleTools, toolChoice: 'required' });
    await model.chatComplete([{ role: 'user', content: 'hi' }]);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(Array.isArray(payload.tools)).toBe(true);
    expect(payload.tool_choice).toBe('required');
  });

  test('call tools override instance tools', async () => {
    mock = mockFetch(() => jsonResponse(toolCallResponse));
    const otherTool: Tool = {
      type: 'function',
      function: { name: 'other', description: 'other', parameters: { type: 'object' } },
    };
    const model = makeModel('gpt-4', { tools: [otherTool] });
    await model.chatComplete([{ role: 'user', content: 'hi' }], { tools: sampleTools });
    const tools = (mock.requests[0]!.json as { tools: { function: { name: string } }[] }).tools;
    expect(tools).toHaveLength(1);
    expect(tools[0]!.function.name).toBe('get_weather');
  });

  test('tool call response is normalized', async () => {
    mock = mockFetch(() => jsonResponse(toolCallResponse));
    const model = makeModel();
    const result = await model.chatComplete([{ role: 'user', content: 'weather?' }], {
      tools: sampleTools,
    });
    const toolCalls = result.choices[0]!.message.toolCalls!;
    expect(toolCalls).toHaveLength(1);
    expect(toolCalls[0]!.id).toBe('call_abc123');
    expect(toolCalls[0]!.function.name).toBe('get_weather');
    expect(toolCalls[0]!.function.arguments).toBe('{"location": "Tokyo"}');
    expect(result.choices[0]!.finishReason).toBe('tool_calls');
  });

  test('validateToolCalls passes for valid arguments', async () => {
    mock = mockFetch(() => jsonResponse(toolCallResponse));
    const model = makeModel();
    const result = await model.chatComplete([{ role: 'user', content: 'weather?' }], {
      tools: sampleTools,
      validateToolCalls: true,
    });
    expect(result.choices[0]!.message.toolCalls).toHaveLength(1);
  });

  test('validateToolCalls throws for invalid arguments', async () => {
    const badResponse = structuredClone(toolCallResponse);
    badResponse.choices[0]!.message.tool_calls[0]!.function.arguments = '{"city": "Tokyo"}';
    mock = mockFetch(() => jsonResponse(badResponse));
    const model = makeModel();
    await expect(
      model.chatComplete([{ role: 'user', content: 'weather?' }], {
        tools: sampleTools,
        validateToolCalls: true,
      }),
    ).rejects.toBeInstanceOf(ToolCallValidationError);
  });

  test('chatCompleteStream yields normalized chunks and stops at [DONE]', async () => {
    mock = mockFetch(() =>
      sseResponse([
        {
          id: 'chunk-1',
          created: 1,
          model: 'gpt-4',
          choices: [{ index: 0, delta: { role: 'assistant', content: 'Hel' }, finish_reason: null }],
        },
        {
          id: 'chunk-2',
          created: 2,
          model: 'gpt-4',
          choices: [{ index: 0, delta: { content: 'lo' }, finish_reason: 'stop' }],
        },
        '[DONE]',
      ]),
    );
    const model = makeModel();
    const chunks = [];
    for await (const chunk of model.chatCompleteStream([{ role: 'user', content: 'hi' }])) {
      chunks.push(chunk);
    }
    expect((mock.requests[0]!.json as Record<string, unknown>).stream).toBe(true);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]!.choices[0]!.delta.content).toBe('Hel');
    expect(chunks[1]!.choices[0]!.delta.content).toBe('lo');
    expect(chunks[1]!.choices[0]!.finishReason).toBe('stop');
  });

  test('listModels filters to gpt models', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        data: [
          { id: 'gpt-4', owned_by: 'openai' },
          { id: 'gpt-3.5-turbo', owned_by: 'openai' },
          { id: 'dall-e-3', owned_by: 'openai' },
          { id: 'whisper-1', owned_by: 'openai' },
        ],
      }),
    );
    const model = makeModel();
    const models = await model.listModels();
    expect(mock.requests[0]!.url).toBe('https://api.openai.com/v1/models');
    expect(models.map((m) => m.id)).toEqual(['gpt-4', 'gpt-3.5-turbo']);
    expect(models[0]!.ownedBy).toBe('openai');
  });

  test('API errors are raised with provider label', async () => {
    mock = mockFetch(() => errorResponse(401, '{"error": {"message": "Invalid key"}}'));
    const model = makeModel();
    await expect(model.chatComplete([{ role: 'user', content: 'hi' }])).rejects.toThrow(
      /OpenAI API error \(401\)/,
    );
  });

  test('streaming errors are raised before yielding', async () => {
    mock = mockFetch(() => errorResponse(500, 'boom'));
    const model = makeModel();
    const iterate = async () => {
      for await (const _ of model.chatCompleteStream([{ role: 'user', content: 'hi' }])) {
        // no-op
      }
    };
    await expect(iterate()).rejects.toThrow(/OpenAI API error \(500\)/);
  });
});
