import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { PerplexityLanguageModel } from '../../../src/providers/llm/perplexity.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  sseResponse,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['PERPLEXITY_API_KEY', 'PERPLEXITY_BASE_URL'];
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
  id: 'pplx-1',
  created: 1700000005,
  model: 'sonar-pro',
  usage: { prompt_tokens: 6, completion_tokens: 8, total_tokens: 14 },
  choices: [
    { index: 0, message: { role: 'assistant', content: 'Search result' }, finish_reason: 'stop' },
  ],
};

function makeModel(modelName = 'sonar-pro', config: Record<string, unknown> = {}) {
  return new PerplexityLanguageModel(modelName, { apiKey: 'pplx-key', ...config });
}

describe('PerplexityLanguageModel', () => {
  test('provider name and default model', () => {
    expect(makeModel().provider).toBe('perplexity');
    expect(new PerplexityLanguageModel(undefined, { apiKey: 'k' }).getModelName()).toBe(
      'llama-3-sonar-large-32k-online',
    );
  });

  test('initialization with env vars', () => {
    process.env.PERPLEXITY_API_KEY = 'env-key';
    process.env.PERPLEXITY_BASE_URL = 'https://proxy.pplx.example/';
    const model = new PerplexityLanguageModel('sonar');
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://proxy.pplx.example');
  });

  test('default base URL', () => {
    expect(makeModel().baseUrl).toBe('https://api.perplexity.ai');
  });

  test('initialization without api key throws', () => {
    expect(() => new PerplexityLanguageModel('sonar')).toThrow(
      'Perplexity API key not found. Set the PERPLEXITY_API_KEY environment variable.',
    );
  });

  test('chatComplete sends payload and normalizes response', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const result = await makeModel().chatComplete([{ role: 'user', content: 'news?' }]);

    const req = mock.requests[0]!;
    expect(req.url).toBe('https://api.perplexity.ai/chat/completions');
    expect(req.headers.authorization).toBe('Bearer pplx-key');
    const payload = req.json as Record<string, unknown>;
    expect(payload.model).toBe('sonar-pro');
    expect(payload.stream).toBe(false);
    expect(payload.temperature).toBe(1.0);
    expect(payload.top_p).toBe(0.9);

    expect(result.provider).toBe('perplexity');
    expect(result.content).toBe('Search result');
    expect(result.usage!.totalTokens).toBe(14);
  });

  test('default max_tokens (850) is omitted, per-call 850 honored', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel();
    await model.chatComplete([{ role: 'user', content: 'hi' }]);
    expect((mock.requests[0]!.json as Record<string, unknown>).max_tokens).toBeUndefined();

    await model.chatComplete([{ role: 'user', content: 'hi' }], { maxTokens: 850 });
    expect((mock.requests[1]!.json as Record<string, unknown>).max_tokens).toBe(850);
  });

  test('structured json maps to response_format text', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel('sonar-pro', { structured: { type: 'json' } }).chatComplete([
      { role: 'user', content: 'hi' },
    ]);
    expect((mock.requests[0]!.json as Record<string, unknown>).response_format).toEqual({
      type: 'text',
    });
  });

  test('perplexity-specific web search params are sent', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('sonar-pro', {
      searchDomainFilter: ['example.com'],
      returnImages: false,
      returnRelatedQuestions: true,
      searchRecencyFilter: 'week',
      webSearchOptions: { search_context_size: 'high' },
    });
    await model.chatComplete([{ role: 'user', content: 'news?' }]);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.search_domain_filter).toEqual(['example.com']);
    expect(payload.return_images).toBe(false);
    expect(payload.return_related_questions).toBe(true);
    expect(payload.search_recency_filter).toBe('week');
    expect(payload.web_search_options).toEqual({ search_context_size: 'high' });
  });

  test('web search params omitted when not configured', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel().chatComplete([{ role: 'user', content: 'hi' }]);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect('search_domain_filter' in payload).toBe(false);
    expect('return_images' in payload).toBe(false);
    expect('web_search_options' in payload).toBe(false);
  });

  test('tools are sent without strict flag', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel().chatComplete([{ role: 'user', content: 'weather?' }], {
      tools: [
        {
          type: 'function',
          function: {
            name: 'get_weather',
            description: 'Get weather',
            parameters: { type: 'object', properties: {} },
            strict: true,
          },
        },
      ],
      toolChoice: 'auto',
    });
    const payload = mock.requests[0]!.json as {
      tools: { function: Record<string, unknown> }[];
      tool_choice: string;
    };
    expect(payload.tools[0]!.function.strict).toBeUndefined();
    expect(payload.tool_choice).toBe('auto');
  });

  test('chatCompleteStream yields normalized chunks', async () => {
    mock = mockFetch(() =>
      sseResponse([
        {
          id: 'c1',
          created: 1,
          model: 'sonar-pro',
          choices: [{ index: 0, delta: { role: 'assistant', content: 'Sea' }, finish_reason: null }],
        },
        {
          id: 'c2',
          created: 2,
          model: 'sonar-pro',
          choices: [{ index: 0, delta: { content: 'rch' }, finish_reason: 'stop' }],
        },
        '[DONE]',
      ]),
    );
    const chunks = [];
    for await (const chunk of makeModel().chatCompleteStream([{ role: 'user', content: 'hi' }])) {
      chunks.push(chunk);
    }
    expect((mock.requests[0]!.json as Record<string, unknown>).stream).toBe(true);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]!.choices[0]!.delta.content).toBe('Sea');
    expect(chunks[1]!.choices[0]!.finishReason).toBe('stop');
  });

  test('listModels returns known models without HTTP call', async () => {
    mock = mockFetch(() => errorResponse(500, 'should not be called'));
    const models = await makeModel().listModels();
    expect(mock.requests).toHaveLength(0);
    expect(models.map((m) => m.id)).toEqual([
      'sonar-deep-research',
      'sonar-reasoning-pro',
      'sonar-reasoning',
      'sonar-pro',
      'sonar',
      'r1-1776',
    ]);
    expect(models[0]!.ownedBy).toBe('Perplexity');
  });

  test('API errors are labeled', async () => {
    mock = mockFetch(() => errorResponse(401, 'unauthorized'));
    await expect(makeModel().chatComplete([{ role: 'user', content: 'hi' }])).rejects.toThrow(
      /Perplexity API error \(401\)/,
    );
  });
});
