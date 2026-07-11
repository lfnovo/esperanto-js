import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { AzureLanguageModel } from '../../../src/providers/llm/azure.js';
import type { Tool } from '../../../src/types/tools.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  sseResponse,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = [
  'AZURE_OPENAI_API_KEY',
  'AZURE_OPENAI_API_KEY_LLM',
  'AZURE_OPENAI_ENDPOINT',
  'AZURE_OPENAI_ENDPOINT_LLM',
  'AZURE_OPENAI_API_VERSION',
  'AZURE_OPENAI_API_VERSION_LLM',
  'OPENAI_API_VERSION',
];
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
  id: 'chatcmpl-az',
  created: 1700000001,
  model: 'gpt-4',
  usage: { prompt_tokens: 3, completion_tokens: 4, total_tokens: 7 },
  choices: [
    { index: 0, message: { role: 'assistant', content: 'Azure says hi' }, finish_reason: 'stop' },
  ],
};

const baseConfig = {
  apiKey: 'azure-key',
  baseUrl: 'https://my-resource.openai.azure.com/',
  apiVersion: '2024-02-01',
};

function makeModel(modelName = 'gpt-4-deployment', config: Record<string, unknown> = {}) {
  return new AzureLanguageModel(modelName, { ...baseConfig, ...config });
}

describe('AzureLanguageModel', () => {
  test('provider name', () => {
    expect(makeModel().provider).toBe('azure');
  });

  test('initialization with direct params', () => {
    const model = makeModel();
    expect(model.apiKey).toBe('azure-key');
    expect(model.azureEndpoint).toBe('https://my-resource.openai.azure.com');
    expect(model.apiVersion).toBe('2024-02-01');
    expect(model.deploymentName).toBe('gpt-4-deployment');
  });

  test('initialization from env vars including LLM-specific precedence', () => {
    process.env.AZURE_OPENAI_API_KEY = 'generic-key';
    process.env.AZURE_OPENAI_API_KEY_LLM = 'llm-key';
    process.env.AZURE_OPENAI_ENDPOINT = 'https://env.openai.azure.com';
    process.env.AZURE_OPENAI_API_VERSION = '2023-05-15';
    const model = new AzureLanguageModel('deploy-1');
    expect(model.apiKey).toBe('llm-key');
    expect(model.azureEndpoint).toBe('https://env.openai.azure.com');
    expect(model.apiVersion).toBe('2023-05-15');
  });

  test('OPENAI_API_VERSION is honored for backward compatibility', () => {
    process.env.OPENAI_API_VERSION = 'compat-version';
    const model = new AzureLanguageModel('deploy-1', {
      apiKey: 'k',
      baseUrl: 'https://x.openai.azure.com',
    });
    expect(model.apiVersion).toBe('compat-version');
  });

  test('missing api key throws', () => {
    expect(
      () =>
        new AzureLanguageModel('deploy-1', {
          baseUrl: baseConfig.baseUrl,
          apiVersion: baseConfig.apiVersion,
        }),
    ).toThrow(/Azure OpenAI API key not found/);
  });

  test('missing endpoint throws', () => {
    expect(
      () => new AzureLanguageModel('deploy-1', { apiKey: 'k', apiVersion: 'v' }),
    ).toThrow(/Azure OpenAI endpoint not found/);
  });

  test('missing api version throws', () => {
    expect(
      () => new AzureLanguageModel('deploy-1', { apiKey: 'k', baseUrl: baseConfig.baseUrl }),
    ).toThrow(/Azure OpenAI API version not found/);
  });

  test('missing deployment name throws', () => {
    expect(() => new AzureLanguageModel(undefined, { ...baseConfig })).toThrow(
      /deployment name/,
    );
  });

  test('chatComplete builds Azure URL and uses api-key header', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel();
    const result = await model.chatComplete([{ role: 'user', content: 'hi' }]);

    const req = mock.requests[0]!;
    expect(req.url).toBe(
      'https://my-resource.openai.azure.com/openai/deployments/gpt-4-deployment/chat/completions?api-version=2024-02-01',
    );
    expect(req.headers['api-key']).toBe('azure-key');
    expect(req.headers.authorization).toBeUndefined();

    const payload = req.json as Record<string, unknown>;
    expect(payload.model).toBe('gpt-4-deployment');
    expect(payload.stream).toBe(false);
    expect(payload.max_tokens).toBe(850);
    expect(payload.temperature).toBe(1.0);
    expect(payload.top_p).toBe(0.9);

    expect(result.provider).toBe('azure');
    expect(result.content).toBe('Azure says hi');
    expect(result.usage!.totalTokens).toBe(7);
  });

  test('reasoning model uses max_completion_tokens and drops temperature/top_p', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('o1-deployment');
    await model.chatComplete([{ role: 'user', content: 'hi' }], { maxTokens: 1000 });
    const payload = mock!.requests[0]!.json as Record<string, unknown>;
    expect(payload.max_completion_tokens).toBe(1000);
    expect(payload.max_tokens).toBeUndefined();
    expect(payload.temperature).toBeUndefined();
    expect(payload.top_p).toBeUndefined();
  });

  test('reasoning model default 850 max tokens is skipped', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('gpt-5-deployment');
    await model.chatComplete([{ role: 'user', content: 'hi' }]);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.max_completion_tokens).toBeUndefined();
    expect(payload.max_tokens).toBeUndefined();
  });

  test('reasoning model per-call 850 is honored', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('o3-deployment');
    await model.chatComplete([{ role: 'user', content: 'hi' }], { maxTokens: 850 });
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.max_completion_tokens).toBe(850);
  });

  test('system messages are NOT transformed (unlike OpenAI o1)', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('o1-deployment');
    await model.chatComplete([
      { role: 'system', content: 'be helpful' },
      { role: 'user', content: 'hi' },
    ]);
    const messages = (mock.requests[0]!.json as { messages: { role: string }[] }).messages;
    expect(messages[0]!.role).toBe('system');
  });

  test('structured json sets response_format', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('gpt-4-deployment', { structured: { type: 'json_object' } });
    await model.chatComplete([{ role: 'user', content: 'hi' }]);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.response_format).toEqual({ type: 'json_object' });
  });

  test('invalid structured type throws', async () => {
    mock = mockFetch(() => jsonResponse(completionResponse));
    const model = makeModel('gpt-4-deployment', { structured: { type: 'xml' } });
    await expect(model.chatComplete([{ role: 'user', content: 'hi' }])).rejects.toThrow(
      /Invalid 'type' in structured output/,
    );
  });

  test('tools are sent and tool call responses normalized', async () => {
    const tools: Tool[] = [
      {
        type: 'function',
        function: {
          name: 'get_weather',
          description: 'Get weather',
          parameters: { type: 'object', properties: { location: { type: 'string' } } },
        },
      },
    ];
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
                  id: 'call_1',
                  type: 'function',
                  function: { name: 'get_weather', arguments: '{"location": "SF"}' },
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
      tools,
      toolChoice: 'auto',
    });
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(Array.isArray(payload.tools)).toBe(true);
    expect(payload.tool_choice).toBe('auto');
    expect(result.choices[0]!.message.toolCalls![0]!.function.name).toBe('get_weather');
  });

  test('streaming skips metadata-only chunks with empty choices', async () => {
    mock = mockFetch(() =>
      sseResponse([
        { id: 'meta', created: 1, model: 'gpt-4', choices: [] },
        {
          id: 'c1',
          created: 2,
          model: 'gpt-4',
          choices: [{ index: 0, delta: { content: 'hello' }, finish_reason: null }],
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
    expect(chunks).toHaveLength(1);
    expect(chunks[0]!.choices[0]!.delta.content).toBe('hello');
  });

  test('listModels returns empty list', async () => {
    expect(await makeModel().listModels()).toEqual([]);
  });

  test('API errors are labeled', async () => {
    mock = mockFetch(() => errorResponse(403, 'denied'));
    const model = makeModel();
    await expect(model.chatComplete([{ role: 'user', content: 'hi' }])).rejects.toThrow(
      /Azure OpenAI API error \(403\)/,
    );
  });
});
