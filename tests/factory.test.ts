import { describe, expect, test } from 'bun:test';

import { AIFactory } from '../src/factory.js';
import { OpenAICompatibleLanguageModel } from '../src/providers/llm/openai-compatible.js';

const config = { apiKey: 'test-key' };

describe('AIFactory.createLanguage', () => {
  test('creates class-based providers', () => {
    const model = AIFactory.createLanguage('openai', 'gpt-4o', config);
    expect(model.provider).toBe('openai');
    expect(model.getModelName()).toBe('gpt-4o');
  });

  test('normalizes provider names (case and underscores)', () => {
    const model = AIFactory.createLanguage('OpenAI_Compatible', 'my-model', {
      ...config,
      baseUrl: 'https://example.com/v1',
    });
    expect(model).toBeInstanceOf(OpenAICompatibleLanguageModel);
  });

  test('resolves profile providers to OpenAICompatibleLanguageModel', () => {
    const model = AIFactory.createLanguage('deepseek', 'deepseek-chat', config);
    expect(model).toBeInstanceOf(OpenAICompatibleLanguageModel);
    expect(model.getModelName()).toBe('deepseek-chat');
  });

  test('registered user profiles become creatable providers', () => {
    AIFactory.registerOpenAICompatibleProfile({
      name: 'factory-test-provider',
      baseUrl: 'https://api.example.com/v1',
      apiKeyEnv: 'FACTORY_TEST_KEY',
      defaultModel: 'model-x',
    });
    const model = AIFactory.createLanguage('factory-test-provider', 'model-x', config);
    expect(model).toBeInstanceOf(OpenAICompatibleLanguageModel);
  });

  test('unknown provider error lists supported providers including profiles', () => {
    expect(() => AIFactory.createLanguage('nope', 'model')).toThrow(/deepseek/);
    expect(() => AIFactory.createLanguage('nope', 'model')).toThrow(/anthropic/);
  });
});

describe('AIFactory other capabilities', () => {
  test('createEmbedding', () => {
    const model = AIFactory.createEmbedding('openai', 'text-embedding-3-small', config);
    expect(model.provider).toBe('openai');
  });

  test('createReranker', () => {
    const model = AIFactory.createReranker('jina', 'jina-reranker-v2-base-multilingual', config);
    expect(model.provider).toBe('jina');
  });

  test('createSpeechToText', () => {
    const model = AIFactory.createSpeechToText('openai', 'whisper-1', config);
    expect(model.provider).toBe('openai');
  });

  test('createTextToSpeech', () => {
    const model = AIFactory.createTextToSpeech('openai', 'tts-1', config);
    expect(model.provider).toBe('openai');
  });

  test('unknown embedding provider throws', () => {
    expect(() => AIFactory.createEmbedding('nope', 'm')).toThrow(/not supported for embedding/);
  });
});

describe('AIFactory.getAvailableProviders', () => {
  test('returns all capability groups', () => {
    const providers = AIFactory.getAvailableProviders();
    expect(providers.language).toContain('openai');
    expect(providers.language).toContain('deepseek'); // profile
    expect(providers.embedding).toContain('jina');
    expect(providers.speech_to_text).toContain('deepgram');
    expect(providers.text_to_speech).toContain('elevenlabs');
    expect(providers.reranker).toContain('voyage');
  });
});
