import { describe, expect, test } from 'bun:test';

import {
  BUILTIN_PROFILES,
  getAllProfileNames,
  getProfile,
  registerProfile,
} from '../../../src/providers/llm/profiles.js';

describe('profiles', () => {
  test('builtin profiles are available', () => {
    expect(getProfile('deepseek')?.baseUrl).toBe('https://api.deepseek.com/v1');
    expect(getProfile('xai')?.supportsResponseFormat).toBe(false);
    expect(getProfile('dashscope')?.defaultModel).toBe('qwen-plus');
    expect(getProfile('minimax')?.ownedBy).toBe('MiniMax');
  });

  test('unknown profile returns null', () => {
    expect(getProfile('unknown-provider')).toBeNull();
  });

  test('user profiles can be registered and take precedence', () => {
    registerProfile({
      name: 'together',
      baseUrl: 'https://api.together.xyz/v1',
      apiKeyEnv: 'TOGETHER_API_KEY',
      defaultModel: 'meta-llama/Llama-3-70b-chat-hf',
    });
    expect(getProfile('together')?.apiKeyEnv).toBe('TOGETHER_API_KEY');
    expect(getAllProfileNames().has('together')).toBe(true);
  });

  test('profile names are normalized on registration', () => {
    registerProfile({
      name: 'My_Provider',
      baseUrl: 'https://example.com/v1',
      apiKeyEnv: 'MY_KEY',
      defaultModel: 'model-1',
    });
    expect(getProfile('my-provider')).not.toBeNull();
  });

  test('registration requires a name', () => {
    expect(() =>
      registerProfile({ name: '', baseUrl: 'x', apiKeyEnv: 'y', defaultModel: 'z' }),
    ).toThrow(/name/);
  });

  test('builtins include the four documented profiles', () => {
    expect(Object.keys(BUILTIN_PROFILES).sort()).toEqual([
      'dashscope',
      'deepseek',
      'minimax',
      'xai',
    ]);
  });
});
