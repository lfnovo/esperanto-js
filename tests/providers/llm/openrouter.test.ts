import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { OpenRouterLanguageModel } from '../../../src/providers/llm/openrouter.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  sseResponse,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['OPENROUTER_API_KEY', 'OPENROUTER_BASE_URL'];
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
  id: 'gen-or-1',
  created: 1700000004,
  model: 'anthropic/claude-3.5-sonnet',
  usage: { prompt_tokens: 4, completion_tokens: 6, total_tokens: 10 },
  choices: [
    { index: 0, message: { role: 'assistant', content: 'Routed reply' }, finish_reason: 'stop' },
  ],
};

function makeModel(modelName = 'anthropic/claude-3.5-sonnet', config: Record<string, unknown> = {}) {
  return new OpenRouterLanguageModel(modelName, { apiKey: 'or-key', ...config });
}

describe('OpenRouterLanguageModel', () => {
  test('provider name and default model', () => {
    expect(makeModel().provider).toBe('openrouter');
    expect(new OpenRouterLanguageModel(undefined, { apiKey: 'k' }).getModelName()).toBe(
      'anthropic/claude-2',
    );
  });

  test('initialization with env vars', () => {
    process.env.OPENROUTER_API_KEY = 'env-key';
    process.env.OPENROUTER_BASE_URL = 'https://proxy.openrouter.example/v1/';
    const model = new OpenRouterLanguageModel('some/model');
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://proxy.openrouter.example/v1');
  });

  test('default base URL', () => {
    expect(makeModel().baseUrl).toBe('https://openrouter.ai/api/v1');
  });

  test('initialization without api key throws', () => {
    expect(() => new OpenRouterLanguageModel('m')).toThrow(
      'OpenRouter API key not found. Set the OPENROUTER_API_KEY environment variable.',
    );
  });

  test('required OpenRouter headers are sent', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel().chatComplete([{ role: 'user', content: 'hi' }]);
    const headers = mock.requests[0]!.headers;
    expect(headers.authorization).toBe('Bearer or-key');
    expect(headers['http-referer']).toBe('https://github.com/lfnovo/esperanto');
    expect(headers['x-title']).toBe('Esperanto');
  });

  test('chatComplete normalizes response', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const result = await makeModel().chatComplete([{ role: 'user', content: 'hi' }]);
    expect(mock.requests[0]!.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(result.provider).toBe('openrouter');
    expect(result.content).toBe('Routed reply');
    expect(result.usage!.totalTokens).toBe(10);
  });

  test('response_format dropped for non-OpenAI models', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel('anthropic/claude-3.5-sonnet', { structured: { type: 'json' } }).chatComplete([
      { role: 'user', content: 'hi' },
    ]);
    expect(
      (mock.requests[0]!.json as Record<string, unknown>).response_format,
    ).toBeUndefined();
  });

  test('response_format kept for openai/ and gpt- models', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel('openai/gpt-4o', { structured: { type: 'json' } }).chatComplete([
      { role: 'user', content: 'hi' },
    ]);
    expect((mock.requests[0]!.json as Record<string, unknown>).response_format).toEqual({
      type: 'json_object',
    });
  });

  test('tools and tool_choice in payload', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel().chatComplete([{ role: 'user', content: 'weather?' }], {
      tools: [
        {
          type: 'function',
          function: {
            name: 'get_weather',
            description: 'Get weather',
            parameters: { type: 'object', properties: {} },
          },
        },
      ],
      toolChoice: 'required',
    });
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(Array.isArray(payload.tools)).toBe(true);
    expect(payload.tool_choice).toBe('required');
  });

  test('chatCompleteStream yields normalized chunks', async () => {
    mock = mockFetch(() =>
      sseResponse([
        {
          id: 'c1',
          created: 1,
          model: 'anthropic/claude-3.5-sonnet',
          choices: [{ index: 0, delta: { role: 'assistant', content: 'Rou' }, finish_reason: null }],
        },
        {
          id: 'c2',
          created: 2,
          model: 'anthropic/claude-3.5-sonnet',
          choices: [{ index: 0, delta: { content: 'ted' }, finish_reason: 'stop' }],
        },
        '[DONE]',
      ]),
    );
    const chunks = [];
    for await (const chunk of makeModel().chatCompleteStream([{ role: 'user', content: 'hi' }])) {
      chunks.push(chunk);
    }
    expect(chunks).toHaveLength(2);
    expect(chunks[0]!.choices[0]!.delta.content).toBe('Rou');
    expect(chunks[1]!.choices[0]!.finishReason).toBe('stop');
  });

  test('listModels excludes embedding/speech models and derives ownedBy', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        data: [
          { id: 'anthropic/claude-3.5-sonnet', context_window: 200000 },
          { id: 'openai/gpt-4o' },
          { id: 'text-embedding-ada-002' },
          { id: 'whisper-large' },
          { id: 'tts-1' },
          { id: 'standalone-model' },
        ],
      }),
    );
    const models = await makeModel().listModels();
    expect(models.map((m) => m.id)).toEqual([
      'anthropic/claude-3.5-sonnet',
      'openai/gpt-4o',
      'standalone-model',
    ]);
    expect(models[0]!.ownedBy).toBe('anthropic');
    expect(models[0]!.contextWindow).toBe(200000);
    expect(models[2]!.ownedBy).toBe('OpenRouter');
  });

  test('API errors are labeled', async () => {
    mock = mockFetch(() => errorResponse(402, 'insufficient credits'));
    await expect(makeModel().chatComplete([{ role: 'user', content: 'hi' }])).rejects.toThrow(
      /OpenRouter API error \(402\)/,
    );
  });
});
