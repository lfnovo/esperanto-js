import { afterEach, describe, expect, test } from 'bun:test';

import { DEFAULT_TIMEOUTS, getTimeout, validateTimeout } from '../../src/utils/timeout.js';

afterEach(() => {
  delete process.env.ESPERANTO_LLM_TIMEOUT;
  delete process.env.ESPERANTO_STT_TIMEOUT;
});

describe('validateTimeout', () => {
  test('accepts valid values', () => {
    expect(validateTimeout(60)).toBe(60);
    expect(validateTimeout(0.5)).toBe(0.5);
    expect(validateTimeout(3600)).toBe(3600);
  });

  test('rejects non-numbers, non-positive, and >1h', () => {
    expect(() => validateTimeout('60' as unknown)).toThrow(/must be a number/);
    expect(() => validateTimeout(0)).toThrow(/must be positive/);
    expect(() => validateTimeout(-5)).toThrow(/must be positive/);
    expect(() => validateTimeout(3601)).toThrow(/cannot exceed/);
  });
});

describe('getTimeout', () => {
  test('uses provider defaults', () => {
    expect(getTimeout({}, 'language')).toBe(60);
    expect(getTimeout({}, 'speech_to_text')).toBe(300);
    expect(getTimeout({}, 'text_to_speech')).toBe(300);
    expect(getTimeout({}, 'embedding')).toBe(60);
    expect(getTimeout({}, 'reranker')).toBe(60);
  });

  test('config takes priority over env and default', () => {
    process.env.ESPERANTO_LLM_TIMEOUT = '90';
    expect(getTimeout({ timeout: 120 }, 'language')).toBe(120);
  });

  test('env takes priority over default', () => {
    process.env.ESPERANTO_LLM_TIMEOUT = '90';
    expect(getTimeout({}, 'language')).toBe(90);
  });

  test('invalid env value throws with env var name', () => {
    process.env.ESPERANTO_LLM_TIMEOUT = 'abc';
    expect(() => getTimeout({}, 'language')).toThrow(/ESPERANTO_LLM_TIMEOUT/);
  });

  test('invalid config timeout throws', () => {
    expect(() => getTimeout({ timeout: -1 }, 'language')).toThrow(/positive/);
  });

  test('defaults table is complete', () => {
    expect(Object.keys(DEFAULT_TIMEOUTS).sort()).toEqual([
      'embedding',
      'language',
      'reranker',
      'speech_to_text',
      'text_to_speech',
    ]);
  });
});
