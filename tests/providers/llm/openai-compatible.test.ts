import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { OpenAICompatibleLanguageModel } from '../../../src/providers/llm/openai-compatible.js';
import { registerProfile } from '../../../src/providers/llm/profiles.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  sseResponse,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = [
  'OPENAI_COMPATIBLE_API_KEY',
  'OPENAI_COMPATIBLE_API_KEY_LLM',
  'OPENAI_COMPATIBLE_BASE_URL',
  'OPENAI_COMPATIBLE_BASE_URL_LLM',
  'DEEPSEEK_API_KEY',
  'DEEPSEEK_BASE_URL',
  'XAI_API_KEY',
  'XAI_BASE_URL',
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
  id: 'chatcmpl-1',
  created: 1700000000,
  model: 'test-model',
  usage: { prompt_tokens: 5, completion_tokens: 7, total_tokens: 12 },
  choices: [
    { index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' },
  ],
};

function makeModel(config: Record<string, unknown> = {}, modelName = 'test-model') {
  return new OpenAICompatibleLanguageModel(modelName, {
    apiKey: 'test-key',
    baseUrl: 'http://localhost:8080/v1',
    ...config,
  });
}

describe('OpenAICompatibleLanguageModel', () => {
  describe('configuration', () => {
    test('provider name and default model without profile', () => {
      const model = makeModel();
      expect(model.provider).toBe('openai-compatible');
      expect(
        new OpenAICompatibleLanguageModel(undefined, {
          apiKey: 'k',
          baseUrl: 'http://x/v1',
        }).getModelName(),
      ).toBe('gpt-3.5-turbo');
    });

    test('initialization with direct params', () => {
      const model = makeModel();
      expect(model.apiKey).toBe('test-key');
      expect(model.baseUrl).toBe('http://localhost:8080/v1');
    });

    test('initialization with env vars', () => {
      process.env.OPENAI_COMPATIBLE_BASE_URL = 'http://env-host/v1';
      process.env.OPENAI_COMPATIBLE_API_KEY = 'env-key';
      const model = new OpenAICompatibleLanguageModel('m');
      expect(model.baseUrl).toBe('http://env-host/v1');
      expect(model.apiKey).toBe('env-key');
    });

    test('LLM-specific env vars take precedence', () => {
      process.env.OPENAI_COMPATIBLE_BASE_URL = 'http://generic/v1';
      process.env.OPENAI_COMPATIBLE_BASE_URL_LLM = 'http://llm-specific/v1';
      process.env.OPENAI_COMPATIBLE_API_KEY = 'generic-key';
      process.env.OPENAI_COMPATIBLE_API_KEY_LLM = 'llm-key';
      const model = new OpenAICompatibleLanguageModel('m');
      expect(model.baseUrl).toBe('http://llm-specific/v1');
      expect(model.apiKey).toBe('llm-key');
    });

    test('missing base URL throws mentioning both env vars', () => {
      expect(() => new OpenAICompatibleLanguageModel('m', { apiKey: 'k' })).toThrow(
        /OPENAI_COMPATIBLE_BASE_URL_LLM.*OPENAI_COMPATIBLE_BASE_URL/s,
      );
    });

    test('missing api key defaults to not-required', () => {
      const model = new OpenAICompatibleLanguageModel('m', { baseUrl: 'http://x/v1' });
      expect(model.apiKey).toBe('not-required');
    });

    test('trailing slashes are stripped from base URL', () => {
      const model = makeModel({ baseUrl: 'http://localhost:8080/v1///' });
      expect(model.baseUrl).toBe('http://localhost:8080/v1');
    });
  });

  describe('profiles', () => {
    test('deepseek profile resolves defaults', () => {
      process.env.DEEPSEEK_API_KEY = 'ds-key';
      const model = new OpenAICompatibleLanguageModel(undefined, { profileName: 'deepseek' });
      expect(model.provider).toBe('deepseek');
      expect(model.baseUrl).toBe('https://api.deepseek.com/v1');
      expect(model.apiKey).toBe('ds-key');
      expect(model.getModelName()).toBe('deepseek-chat');
    });

    test('profile base URL env var override', () => {
      process.env.DEEPSEEK_API_KEY = 'ds-key';
      process.env.DEEPSEEK_BASE_URL = 'https://proxy.example.com/v1/';
      const model = new OpenAICompatibleLanguageModel('deepseek-chat', {
        profileName: 'deepseek',
      });
      expect(model.baseUrl).toBe('https://proxy.example.com/v1');
    });

    test('explicit config beats profile env vars', () => {
      process.env.DEEPSEEK_API_KEY = 'env-key';
      const model = new OpenAICompatibleLanguageModel('deepseek-chat', {
        profileName: 'deepseek',
        apiKey: 'explicit-key',
        baseUrl: 'https://direct.example.com/v1',
      });
      expect(model.apiKey).toBe('explicit-key');
      expect(model.baseUrl).toBe('https://direct.example.com/v1');
    });

    test('unknown profile throws', () => {
      expect(
        () => new OpenAICompatibleLanguageModel('m', { profileName: 'nope-provider' }),
      ).toThrow("Unknown provider profile: 'nope-provider'");
    });

    test('missing profile api key mentions display name and env var', () => {
      expect(
        () => new OpenAICompatibleLanguageModel('m', { profileName: 'deepseek' }),
      ).toThrow(/DeepSeek API key not found.*DEEPSEEK_API_KEY/s);
    });

    test('xai profile disables response_format', async () => {
      process.env.XAI_API_KEY = 'xai-key';
      mock = mockFetch(() => jsonResponse(completionResponse));
      const model = new OpenAICompatibleLanguageModel('grok-2-latest', {
        profileName: 'xai',
        structured: { type: 'json' },
      });
      await model.chatComplete([{ role: 'user', content: 'hi' }]);
      const payload = mock.requests[0]!.json as Record<string, unknown>;
      expect(payload.response_format).toBeUndefined();
    });

    test('profile modelPrefixFilter and ownedBy apply to listModels', async () => {
      process.env.XAI_API_KEY = 'xai-key';
      mock = mockFetch(() =>
        jsonResponse({
          data: [
            { id: 'grok-2-latest', owned_by: 'whatever' },
            { id: 'embedding-1', owned_by: 'whatever' },
          ],
        }),
      );
      const model = new OpenAICompatibleLanguageModel('grok-2-latest', { profileName: 'xai' });
      const models = await model.listModels();
      expect(models).toHaveLength(1);
      expect(models[0]!.id).toBe('grok-2-latest');
      expect(models[0]!.ownedBy).toBe('X.AI');
    });

    test('user registered profile works end to end', async () => {
      registerProfile({
        name: 'compat-test-provider',
        baseUrl: 'https://compat-test.example.com/v1',
        apiKeyEnv: 'COMPAT_TEST_API_KEY',
        defaultModel: 'compat-model-1',
      });
      process.env.COMPAT_TEST_API_KEY = 'ct-key';
      try {
        const model = new OpenAICompatibleLanguageModel(undefined, {
          profileName: 'compat-test-provider',
        });
        expect(model.provider).toBe('compat-test-provider');
        expect(model.baseUrl).toBe('https://compat-test.example.com/v1');
        expect(model.getModelName()).toBe('compat-model-1');
      } finally {
        delete process.env.COMPAT_TEST_API_KEY;
      }
    });
  });

  describe('requests and normalization', () => {
    test('chatComplete sends auth header and payload', async () => {
      mock = mockFetch(() => jsonResponse(completionResponse));
      const model = makeModel();
      const result = await model.chatComplete([{ role: 'user', content: 'hi' }]);
      const req = mock.requests[0]!;
      expect(req.url).toBe('http://localhost:8080/v1/chat/completions');
      expect(req.headers.authorization).toBe('Bearer test-key');
      expect((req.json as Record<string, unknown>).model).toBe('test-model');
      expect(result.content).toBe('ok');
      expect(result.provider).toBe('openai-compatible');
    });

    test('lenient normalization tolerates missing fields', async () => {
      mock = mockFetch(() => jsonResponse({}));
      const model = makeModel();
      const result = await model.chatComplete([{ role: 'user', content: 'hi' }]);
      expect(result.id).toBe('chatcmpl-unknown');
      expect(result.created).toBe(0);
      expect(result.model).toBe('test-model');
      expect(result.choices).toHaveLength(1);
      expect(result.choices[0]!.message.content).toBe('');
      expect(result.choices[0]!.finishReason).toBe('stop');
      expect(result.usage).toEqual({ promptTokens: 0, completionTokens: 0, totalTokens: 0 });
    });

    test('tool calls keep null content in lenient mode', async () => {
      mock = mockFetch(() =>
        jsonResponse({
          id: 'x',
          created: 1,
          model: 'm',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: null,
                tool_calls: [
                  { id: 'c1', type: 'function', function: { name: 'f', arguments: '{}' } },
                ],
              },
              finish_reason: 'tool_calls',
            },
          ],
        }),
      );
      const model = makeModel();
      const result = await model.chatComplete([{ role: 'user', content: 'hi' }]);
      expect(result.choices[0]!.message.content).toBeNull();
      expect(result.choices[0]!.message.toolCalls![0]!.function.name).toBe('f');
    });

    test('streaming yields lenient normalized chunks', async () => {
      mock = mockFetch(() =>
        sseResponse([
          { id: 'c1', created: 1, choices: [{ index: 0, delta: { content: 'a' } }] },
          '[DONE]',
        ]),
      );
      const model = makeModel();
      const chunks = [];
      for await (const chunk of model.chatCompleteStream([{ role: 'user', content: 'hi' }])) {
        chunks.push(chunk);
      }
      expect(chunks).toHaveLength(1);
      expect(chunks[0]!.choices[0]!.delta.content).toBe('a');
      expect(chunks[0]!.model).toBe('test-model');
    });

    test('listModels returns [] on failure', async () => {
      mock = mockFetch(() => errorResponse(404, 'not found'));
      const model = makeModel();
      expect(await model.listModels()).toEqual([]);
    });

    test('listModels without profile uses owned_by or custom', async () => {
      mock = mockFetch(() =>
        jsonResponse({ data: [{ id: 'model-a', owned_by: 'acme' }, { id: 'model-b' }] }),
      );
      const model = makeModel();
      const models = await model.listModels();
      expect(models[0]!.ownedBy).toBe('acme');
      expect(models[1]!.ownedBy).toBe('custom');
    });
  });

  describe('response_format handling', () => {
    test('response_format sent for normal endpoints with structured json', async () => {
      mock = mockFetch(() => jsonResponse(completionResponse));
      const model = makeModel({ structured: { type: 'json' } });
      await model.chatComplete([{ role: 'user', content: 'hi' }]);
      const payload = mock.requests[0]!.json as Record<string, unknown>;
      expect(payload.response_format).toEqual({ type: 'json_object' });
    });

    test('response_format skipped for LM Studio port 1234', async () => {
      mock = mockFetch(() => jsonResponse(completionResponse));
      const model = makeModel({
        baseUrl: 'http://localhost:1234/v1',
        structured: { type: 'json' },
      });
      await model.chatComplete([{ role: 'user', content: 'hi' }]);
      const payload = mock.requests[0]!.json as Record<string, unknown>;
      expect(payload.response_format).toBeUndefined();
    });

    test('port 12345 is not treated as LM Studio', async () => {
      mock = mockFetch(() => jsonResponse(completionResponse));
      const model = makeModel({
        baseUrl: 'http://localhost:12345/v1',
        structured: { type: 'json' },
      });
      await model.chatComplete([{ role: 'user', content: 'hi' }]);
      const payload = mock.requests[0]!.json as Record<string, unknown>;
      expect(payload.response_format).toEqual({ type: 'json_object' });
    });

    test('retries without response_format when endpoint rejects it', async () => {
      let call = 0;
      mock = mockFetch(() => {
        call += 1;
        if (call === 1) {
          return errorResponse(
            400,
            JSON.stringify({
              error: { message: "'response_format.type' must be 'json_schema'" },
            }),
          );
        }
        return jsonResponse(completionResponse);
      });
      const model = makeModel({ structured: { type: 'json' } });
      const result = await model.chatComplete([{ role: 'user', content: 'hi' }]);
      expect(result.content).toBe('ok');
      expect(mock.requests).toHaveLength(2);
      const first = mock.requests[0]!.json as Record<string, unknown>;
      const second = mock.requests[1]!.json as Record<string, unknown>;
      expect(first.response_format).toEqual({ type: 'json_object' });
      expect(second.response_format).toBeUndefined();

      // Flag persists: subsequent calls skip response_format immediately
      await model.chatComplete([{ role: 'user', content: 'hi again' }]);
      const third = mock.requests[2]!.json as Record<string, unknown>;
      expect(third.response_format).toBeUndefined();
      expect(mock.requests).toHaveLength(3);
    });

    test('other errors are not retried', async () => {
      mock = mockFetch(() => errorResponse(500, 'server error'));
      const model = makeModel();
      await expect(model.chatComplete([{ role: 'user', content: 'hi' }])).rejects.toThrow(
        /OpenAI-compatible endpoint API error \(500\)/,
      );
      expect(mock.requests).toHaveLength(1);
    });
  });

  describe('extraBody', () => {
    test('instance extraBody merged into payload', async () => {
      mock = mockFetch(() => jsonResponse(completionResponse));
      const model = makeModel({ extraBody: { enable_thinking: true } });
      await model.chatComplete([{ role: 'user', content: 'hi' }]);
      const payload = mock.requests[0]!.json as Record<string, unknown>;
      expect(payload.enable_thinking).toBe(true);
    });

    test('per-call extraBody wins over instance extras', async () => {
      mock = mockFetch(() => jsonResponse(completionResponse));
      const model = makeModel({ extraBody: { enable_thinking: true, foo: 1 } });
      await model.chatComplete([{ role: 'user', content: 'hi' }], {
        extraBody: { enable_thinking: false },
      });
      const payload = mock.requests[0]!.json as Record<string, unknown>;
      expect(payload.enable_thinking).toBe(false);
      expect(payload.foo).toBe(1);
    });

    test('reserved keys are stripped from extraBody', async () => {
      mock = mockFetch(() => jsonResponse(completionResponse));
      const model = makeModel();
      await model.chatComplete([{ role: 'user', content: 'hi' }], {
        extraBody: {
          stream: true,
          tools: [{ bogus: true }],
          tool_choice: 'required',
          parallel_tool_calls: true,
          custom_key: 'kept',
        },
      });
      const payload = mock.requests[0]!.json as Record<string, unknown>;
      expect(payload.stream).toBe(false);
      expect(payload.tools).toBeUndefined();
      expect(payload.tool_choice).toBeUndefined();
      expect(payload.parallel_tool_calls).toBeUndefined();
      expect(payload.custom_key).toBe('kept');
    });

    test('streaming inherits merged extras', async () => {
      mock = mockFetch(() => sseResponse(['[DONE]']));
      const model = makeModel({ extraBody: { instance_key: 'a' } });
      for await (const _ of model.chatCompleteStream([{ role: 'user', content: 'hi' }], {
        extraBody: { call_key: 'b' },
      })) {
        // drain
      }
      const payload = mock.requests[0]!.json as Record<string, unknown>;
      expect(payload.instance_key).toBe('a');
      expect(payload.call_key).toBe('b');
      expect(payload.stream).toBe(true);
    });
  });
});
