import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { GroqLanguageModel } from '../../../src/providers/llm/groq.js';
import { ToolCallValidationError } from '../../../src/types/exceptions.js';
import type { Tool } from '../../../src/types/tools.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  sseResponse,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['GROQ_API_KEY'];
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
  id: 'chatcmpl-groq',
  created: 1700000002,
  model: 'llama-3.1-8b-instant',
  usage: { prompt_tokens: 8, completion_tokens: 9, total_tokens: 17 },
  choices: [
    { index: 0, message: { role: 'assistant', content: 'Groq reply' }, finish_reason: 'stop' },
  ],
};

const sampleTools: Tool[] = [
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Get weather',
      parameters: {
        type: 'object',
        properties: { location: { type: 'string' } },
        required: ['location'],
      },
    },
  },
];

function makeModel(modelName = 'llama-3.1-8b-instant', config: Record<string, unknown> = {}) {
  return new GroqLanguageModel(modelName, { apiKey: 'groq-key', ...config });
}

describe('GroqLanguageModel', () => {
  test('provider name and default model', () => {
    expect(makeModel().provider).toBe('groq');
    expect(new GroqLanguageModel(undefined, { apiKey: 'k' }).getModelName()).toBe(
      'mixtral-8x7b-32768',
    );
  });

  test('initialization with env var', () => {
    process.env.GROQ_API_KEY = 'env-key';
    const model = new GroqLanguageModel('llama-3.1-8b-instant');
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://api.groq.com/openai/v1');
  });

  test('initialization without api key throws', () => {
    expect(() => new GroqLanguageModel('m')).toThrow('Groq API key not found');
  });

  test('chatComplete sends payload and normalizes response', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel();
    const result = await model.chatComplete([{ role: 'user', content: 'hi' }]);

    const req = mock.requests[0]!;
    expect(req.url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(req.headers.authorization).toBe('Bearer groq-key');
    const payload = req.json as Record<string, unknown>;
    expect(payload.model).toBe('llama-3.1-8b-instant');
    expect(payload.stream).toBe(false);
    expect(payload.temperature).toBe(1.0);
    expect(payload.top_p).toBe(0.9);

    expect(result.provider).toBe('groq');
    expect(result.content).toBe('Groq reply');
    expect(result.usage!.totalTokens).toBe(17);
  });

  test('default max_tokens (850) is omitted from payload', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel().chatComplete([{ role: 'user', content: 'hi' }]);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.max_tokens).toBeUndefined();
  });

  test('per-call maxTokens 850 is honored', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel().chatComplete([{ role: 'user', content: 'hi' }], { maxTokens: 850 });
    expect((mock.requests[0]!.json as Record<string, unknown>).max_tokens).toBe(850);
  });

  test('non-default instance maxTokens is sent', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel('llama-3.1-8b-instant', { maxTokens: 500 }).chatComplete([
      { role: 'user', content: 'hi' },
    ]);
    expect((mock.requests[0]!.json as Record<string, unknown>).max_tokens).toBe(500);
  });

  test('structured json sets response_format', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel('llama-3.1-8b-instant', { structured: { type: 'json' } }).chatComplete([
      { role: 'user', content: 'hi' },
    ]);
    expect((mock.requests[0]!.json as Record<string, unknown>).response_format).toEqual({
      type: 'json_object',
    });
  });

  test('tools, tool_choice and parallel_tool_calls in payload', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        ...completionResponse,
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [
                {
                  id: 'call_g1',
                  type: 'function',
                  function: { name: 'get_weather', arguments: '{"location": "NYC"}' },
                },
              ],
            },
            finish_reason: 'tool_calls',
          },
        ],
      }),
    );
    const model = makeModel();
    const result = await model.chatComplete([{ role: 'user', content: 'weather?' }], {
      tools: sampleTools,
      toolChoice: 'auto',
      parallelToolCalls: false,
    });
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(Array.isArray(payload.tools)).toBe(true);
    expect(payload.tool_choice).toBe('auto');
    expect(payload.parallel_tool_calls).toBe(false);
    expect(result.choices[0]!.message.toolCalls![0]!.id).toBe('call_g1');
  });

  test('validateToolCalls throws for invalid arguments', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        ...completionResponse,
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [
                {
                  id: 'call_bad',
                  type: 'function',
                  function: { name: 'get_weather', arguments: '{"wrong": 1}' },
                },
              ],
            },
            finish_reason: 'tool_calls',
          },
        ],
      }),
    );
    await expect(
      makeModel().chatComplete([{ role: 'user', content: 'weather?' }], {
        tools: sampleTools,
        validateToolCalls: true,
      }),
    ).rejects.toBeInstanceOf(ToolCallValidationError);
  });

  test('chatCompleteStream yields normalized chunks', async () => {
    mock = mockFetch(() =>
      sseResponse([
        {
          id: 'c1',
          created: 1,
          model: 'llama-3.1-8b-instant',
          choices: [{ index: 0, delta: { role: 'assistant', content: 'Gro' }, finish_reason: null }],
        },
        {
          id: 'c2',
          created: 2,
          model: 'llama-3.1-8b-instant',
          choices: [{ index: 0, delta: { content: 'q' }, finish_reason: 'stop' }],
        },
        '[DONE]',
      ]),
    );
    const chunks = [];
    for await (const chunk of makeModel().chatCompleteStream([{ role: 'user', content: 'hi' }])) {
      chunks.push(chunk);
    }
    expect(chunks).toHaveLength(2);
    expect(chunks[0]!.choices[0]!.delta.content).toBe('Gro');
    expect(chunks[1]!.choices[0]!.finishReason).toBe('stop');
  });

  test('listModels sets ownedBy Groq and 128k context', async () => {
    mock = mockFetch(() =>
      jsonResponse({ data: [{ id: 'llama-3.1-8b-instant' }, { id: 'gemma2-9b-it' }] }),
    );
    const models = await makeModel().listModels();
    expect(models).toHaveLength(2);
    expect(models[0]!.ownedBy).toBe('Groq');
    expect(models[0]!.contextWindow).toBe(128000);
  });

  test('API errors are labeled', async () => {
    mock = mockFetch(() => errorResponse(429, 'rate limited'));
    await expect(makeModel().chatComplete([{ role: 'user', content: 'hi' }])).rejects.toThrow(
      /Groq API error \(429\)/,
    );
  });
});
