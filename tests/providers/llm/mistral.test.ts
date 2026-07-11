import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { MistralLanguageModel } from '../../../src/providers/llm/mistral.js';
import type { Tool } from '../../../src/types/tools.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  sseResponse,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['MISTRAL_API_KEY'];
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
  id: 'chatcmpl-mistral',
  created: 1700000003,
  model: 'mistral-large-latest',
  usage: { prompt_tokens: 2, completion_tokens: 3, total_tokens: 5 },
  choices: [
    { index: 0, message: { role: 'assistant', content: 'Bonjour' }, finish_reason: 'stop' },
  ],
};

function makeModel(modelName = 'mistral-large-latest', config: Record<string, unknown> = {}) {
  return new MistralLanguageModel(modelName, { apiKey: 'mistral-key', ...config });
}

describe('MistralLanguageModel', () => {
  test('provider name and default model', () => {
    expect(makeModel().provider).toBe('mistral');
    expect(new MistralLanguageModel(undefined, { apiKey: 'k' }).getModelName()).toBe(
      'mistral-large-latest',
    );
  });

  test('initialization with env var', () => {
    process.env.MISTRAL_API_KEY = 'env-key';
    const model = new MistralLanguageModel('mistral-small-latest');
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://api.mistral.ai/v1');
  });

  test('initialization without api key throws', () => {
    expect(() => new MistralLanguageModel('m')).toThrow(
      'Mistral API key not found. Set MISTRAL_API_KEY environment variable.',
    );
  });

  test('chatComplete sends payload with all generation params', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel();
    const result = await model.chatComplete([{ role: 'user', content: 'salut' }]);

    const req = mock.requests[0]!;
    expect(req.url).toBe('https://api.mistral.ai/v1/chat/completions');
    expect(req.headers.authorization).toBe('Bearer mistral-key');
    expect(req.headers.accept).toBe('application/json');
    const payload = req.json as Record<string, unknown>;
    expect(payload.model).toBe('mistral-large-latest');
    expect(payload.stream).toBe(false);
    // Mistral always sends max_tokens (no 850 default skip)
    expect(payload.max_tokens).toBe(850);
    expect(payload.temperature).toBe(1.0);
    expect(payload.top_p).toBe(0.9);

    expect(result.provider).toBe('mistral');
    expect(result.content).toBe('Bonjour');
  });

  test('per-call overrides are honored', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel().chatComplete([{ role: 'user', content: 'hi' }], {
      maxTokens: 123,
      temperature: 0.1,
      topP: 0.7,
    });
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.max_tokens).toBe(123);
    expect(payload.temperature).toBe(0.1);
    expect(payload.top_p).toBe(0.7);
  });

  test('safePrompt and randomSeed config passthrough', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel('mistral-large-latest', { safePrompt: true, randomSeed: 42 }).chatComplete([
      { role: 'user', content: 'hi' },
    ]);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.safe_prompt).toBe(true);
    expect(payload.random_seed).toBe(42);
  });

  test('structured json sets response_format', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    await makeModel('mistral-large-latest', { structured: { type: 'json' } }).chatComplete([
      { role: 'user', content: 'hi' },
    ]);
    expect((mock.requests[0]!.json as Record<string, unknown>).response_format).toEqual({
      type: 'json_object',
    });
  });

  test('tool definitions exclude the strict flag', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const tools: Tool[] = [
      {
        type: 'function',
        function: {
          name: 'get_weather',
          description: 'Get weather',
          parameters: { type: 'object', properties: { location: { type: 'string' } } },
          strict: true,
        },
      },
    ];
    await makeModel().chatComplete([{ role: 'user', content: 'weather?' }], {
      tools,
      toolChoice: 'auto',
    });
    const payload = mock.requests[0]!.json as {
      tools: { function: Record<string, unknown> }[];
      tool_choice: string;
    };
    expect(payload.tools[0]!.function.strict).toBeUndefined();
    expect(payload.tools[0]!.function.name).toBe('get_weather');
    expect(payload.tool_choice).toBe('auto');
  });

  test('tool call response is normalized', async () => {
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
                  id: 'call_m1',
                  type: 'function',
                  function: { name: 'get_weather', arguments: '{"location": "Paris"}' },
                },
              ],
            },
            finish_reason: 'tool_calls',
          },
        ],
      }),
    );
    const result = await makeModel().chatComplete([{ role: 'user', content: 'weather?' }]);
    const call = result.choices[0]!.message.toolCalls![0]!;
    expect(call.id).toBe('call_m1');
    expect(call.function.arguments).toBe('{"location": "Paris"}');
  });

  test('chatCompleteStream yields normalized chunks', async () => {
    mock = mockFetch(() =>
      sseResponse([
        {
          id: 'c1',
          created: 1,
          model: 'mistral-large-latest',
          choices: [{ index: 0, delta: { role: 'assistant', content: 'Bon' }, finish_reason: null }],
        },
        {
          id: 'c2',
          created: 2,
          model: 'mistral-large-latest',
          choices: [{ index: 0, delta: { content: 'jour' }, finish_reason: 'stop' }],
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
    expect(chunks[0]!.choices[0]!.delta.content).toBe('Bon');
    expect(chunks[1]!.choices[0]!.finishReason).toBe('stop');
  });

  test('listModels maps owned_by with null context window', async () => {
    mock = mockFetch(() =>
      jsonResponse({ data: [{ id: 'mistral-large-latest', owned_by: 'mistralai' }] }),
    );
    const models = await makeModel().listModels();
    expect(models).toEqual([
      { id: 'mistral-large-latest', ownedBy: 'mistralai', contextWindow: null },
    ]);
  });

  test('listModels falls back to known list on API failure', async () => {
    mock = mockFetch(() => errorResponse(500, 'down'));
    const models = await makeModel().listModels();
    expect(models.length).toBe(5);
    expect(models.map((m) => m.id)).toContain('mistral-large-latest');
    expect(models[0]!.contextWindow).toBe(32000);
  });

  test('API errors are labeled', async () => {
    mock = mockFetch(() => errorResponse(400, 'bad request'));
    await expect(makeModel().chatComplete([{ role: 'user', content: 'hi' }])).rejects.toThrow(
      /Mistral API error \(400\)/,
    );
  });
});
