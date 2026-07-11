import { describe, expect, test } from 'bun:test';

import {
  ChatCompletion,
  ChatCompletionChunk,
  DeltaMessage,
  Message,
} from '../../src/types/response.js';

describe('Message', () => {
  test('holds content and role', () => {
    const msg = new Message({ content: 'Hello', role: 'user' });
    expect(msg.content).toBe('Hello');
    expect(msg.role).toBe('user');
    expect(msg.toolCalls).toBeNull();
  });

  test('defaults to null fields', () => {
    const msg = new Message();
    expect(msg.content).toBeNull();
    expect(msg.role).toBeNull();
  });

  test('thinking extracts <think> content', () => {
    const msg = new Message({
      content: '<think>Let me reason...</think>\n\n42',
      role: 'assistant',
    });
    expect(msg.thinking).toBe('Let me reason...');
    expect(msg.cleanedContent).toBe('42');
  });

  test('thinking returns null without think tags', () => {
    const msg = new Message({ content: 'plain answer', role: 'assistant' });
    expect(msg.thinking).toBeNull();
    expect(msg.cleanedContent).toBe('plain answer');
  });

  test('thinking concatenates multiple blocks', () => {
    const msg = new Message({
      content: '<think>first</think>middle<think>second</think>end',
    });
    expect(msg.thinking).toBe('first\n\nsecond');
    expect(msg.cleanedContent).toBe('middleend');
  });

  test('empty think blocks yield null thinking', () => {
    const msg = new Message({ content: '<think>  </think>answer' });
    expect(msg.thinking).toBeNull();
    expect(msg.cleanedContent).toBe('answer');
  });

  test('separate thinking field is merged into content', () => {
    const msg = new Message({ content: 'answer', thinking: 'my reasoning' });
    expect(msg.content).toBe('<think>my reasoning</think>\n\nanswer');
    expect(msg.thinking).toBe('my reasoning');
    expect(msg.cleanedContent).toBe('answer');
  });

  test('thinking field without content produces think-only content', () => {
    const msg = new Message({ thinking: 'only reasoning' });
    expect(msg.content).toBe('<think>only reasoning</think>');
    expect(msg.cleanedContent).toBe('');
  });

  test('multiline thinking blocks are captured', () => {
    const msg = new Message({ content: '<think>line1\nline2</think>ok' });
    expect(msg.thinking).toBe('line1\nline2');
  });
});

describe('ChatCompletion', () => {
  const completion = new ChatCompletion({
    id: 'chatcmpl-123',
    choices: [
      {
        index: 0,
        message: new Message({ content: 'Hello!', role: 'assistant' }),
        finishReason: 'stop',
      },
    ],
    model: 'gpt-4o',
    provider: 'openai',
    created: 1234567890,
    usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
  });

  test('content returns first choice message content', () => {
    expect(completion.content).toBe('Hello!');
  });

  test('defaults object type', () => {
    expect(completion.object).toBe('chat.completion');
  });

  test('content returns empty string without choices', () => {
    const empty = new ChatCompletion({
      id: 'x',
      choices: [],
      model: 'm',
      provider: 'p',
    });
    expect(empty.content).toBe('');
    expect(empty.usage).toBeNull();
    expect(empty.created).toBeNull();
  });
});

describe('ChatCompletionChunk', () => {
  test('holds stream choices', () => {
    const chunk = new ChatCompletionChunk({
      id: 'chunk-1',
      choices: [
        {
          index: 0,
          delta: new DeltaMessage({ content: 'Hel', role: 'assistant' }),
          finishReason: null,
        },
      ],
      model: 'gpt-4o',
      created: 1234567890,
    });
    expect(chunk.object).toBe('chat.completion.chunk');
    expect(chunk.choices[0]?.delta.content).toBe('Hel');
  });
});
