/** Shared helpers for OpenAI-style chat completion wire formats.
 *
 * Used by every provider that speaks the OpenAI chat/completions dialect
 * (OpenAI, Azure, Groq, Mistral, OpenRouter, Perplexity, openai-compatible).
 */

import {
  ChatCompletion,
  ChatCompletionChunk,
  DeltaMessage,
  Message,
  type ChatMessage,
  type Choice,
  type StreamChoice,
  type Usage,
} from '../../types/response.js';
import type { Tool, ToolCall } from '../../types/tools.js';
import { parseSseStream } from '../../utils/http.js';

/** A message in the provider's native (snake_case) wire format. */
export type WireMessage = Record<string, unknown>;

/** Convert Esperanto camelCase chat messages to the OpenAI wire format. */
export function toWireMessages(messages: ChatMessage[]): WireMessage[] {
  return messages.map((msg) => {
    const wire: WireMessage = { role: msg.role };
    if (msg.content !== undefined) wire.content = msg.content;
    if (msg.name !== undefined) wire.name = msg.name;
    if (msg.toolCallId !== undefined) wire.tool_call_id = msg.toolCallId;
    if (msg.toolCalls !== undefined) {
      wire.tool_calls = msg.toolCalls.map((tc) => ({
        id: tc.id,
        type: tc.type,
        function: { name: tc.function.name, arguments: tc.function.arguments },
      }));
    }
    return wire;
  });
}

/** Replace system roles with user roles (OpenAI reasoning-model quirk). */
export function transformMessagesForO1(messages: WireMessage[]): WireMessage[] {
  return messages.map((msg) => (msg.role === 'system' ? { ...msg, role: 'user' } : { ...msg }));
}

/** Convert Esperanto tools to the OpenAI wire format. */
export function toolsToWire(tools: Tool[], includeStrict = true): Record<string, unknown>[] {
  return tools.map((tool) => {
    const fn: Record<string, unknown> = {
      name: tool.function.name,
      description: tool.function.description,
      parameters: tool.function.parameters,
    };
    if (includeStrict && tool.function.strict !== undefined) {
      fn.strict = tool.function.strict;
    }
    return { type: tool.type, function: fn };
  });
}

function parseWireToolCalls(raw: unknown): ToolCall[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw.map((entry) => {
    const tc = (entry ?? {}) as Record<string, unknown>;
    const fn = (tc.function ?? {}) as Record<string, unknown>;
    const call: ToolCall = {
      id: typeof tc.id === 'string' ? tc.id : '',
      type: typeof tc.type === 'string' ? tc.type : 'function',
      function: {
        name: typeof fn.name === 'string' ? fn.name : '',
        arguments: typeof fn.arguments === 'string' ? fn.arguments : '{}',
      },
    };
    if (typeof tc.index === 'number') call.index = tc.index;
    return call;
  });
}

export interface NormalizeOptions {
  /**
   * Lenient mode (openai-compatible endpoints): tolerate missing fields with
   * graceful defaults, keep null content when tool calls are present, and
   * synthesize a default choice when the endpoint returns none.
   */
  lenient?: boolean;
  /** Model name to fall back to when the response omits one. */
  fallbackModel?: string;
}

/** Normalize an OpenAI-format chat completion response. */
export function normalizeCompletion(
  data: Record<string, unknown>,
  provider: string,
  opts: NormalizeOptions = {},
): ChatCompletion {
  const lenient = opts.lenient ?? false;
  const rawChoices = Array.isArray(data.choices) ? (data.choices as Record<string, unknown>[]) : [];

  const choices: Choice[] = rawChoices.map((choice) => {
    const message = (choice.message ?? {}) as Record<string, unknown>;
    const toolCalls = parseWireToolCalls(message.tool_calls);
    const rawContent = (message.content ?? null) as string | null;
    // Strict mode (Python providers): content falls back to "". Lenient mode
    // keeps null content when tool calls are present.
    const content = lenient && toolCalls ? rawContent : rawContent || '';
    return {
      index: typeof choice.index === 'number' ? choice.index : 0,
      message: new Message({
        content,
        role: typeof message.role === 'string' ? message.role : 'assistant',
        toolCalls,
      }),
      finishReason:
        typeof choice.finish_reason === 'string' ? choice.finish_reason : lenient ? 'stop' : null,
    };
  });

  if (lenient && choices.length === 0) {
    choices.push({
      index: 0,
      message: new Message({ content: '', role: 'assistant' }),
      finishReason: 'stop',
    });
  }

  const usageData = (data.usage ?? {}) as Record<string, unknown>;
  const usage: Usage = {
    promptTokens: typeof usageData.prompt_tokens === 'number' ? usageData.prompt_tokens : 0,
    completionTokens:
      typeof usageData.completion_tokens === 'number' ? usageData.completion_tokens : 0,
    totalTokens: typeof usageData.total_tokens === 'number' ? usageData.total_tokens : 0,
  };

  return new ChatCompletion({
    id: typeof data.id === 'string' ? data.id : 'chatcmpl-unknown',
    choices,
    created: typeof data.created === 'number' ? data.created : lenient ? 0 : null,
    model: typeof data.model === 'string' ? data.model : (opts.fallbackModel ?? ''),
    provider,
    usage,
  });
}

/** Normalize an OpenAI-format streaming chunk. */
export function normalizeChunk(
  data: Record<string, unknown>,
  opts: NormalizeOptions = {},
): ChatCompletionChunk {
  const lenient = opts.lenient ?? false;
  const rawChoices = Array.isArray(data.choices) ? (data.choices as Record<string, unknown>[]) : [];

  const choices: StreamChoice[] = rawChoices.map((choice) => {
    const delta = (choice.delta ?? {}) as Record<string, unknown>;
    return {
      index: typeof choice.index === 'number' ? choice.index : 0,
      delta: new DeltaMessage({
        content: typeof delta.content === 'string' ? delta.content : '',
        role: typeof delta.role === 'string' ? delta.role : 'assistant',
        toolCalls: parseWireToolCalls(delta.tool_calls),
      }),
      finishReason: typeof choice.finish_reason === 'string' ? choice.finish_reason : null,
    };
  });

  if (lenient && choices.length === 0) {
    choices.push({
      index: 0,
      delta: new DeltaMessage({ content: '', role: 'assistant' }),
      finishReason: null,
    });
  }

  return new ChatCompletionChunk({
    id: typeof data.id === 'string' ? data.id : 'chatcmpl-unknown',
    choices,
    created: typeof data.created === 'number' ? data.created : 0,
    model: typeof data.model === 'string' ? data.model : (opts.fallbackModel ?? ''),
  });
}

/**
 * Iterate an SSE response body yielding parsed JSON events. Stops at the
 * "[DONE]" sentinel and skips non-JSON payloads.
 */
export async function* sseJsonEvents(
  response: Response,
): AsyncGenerator<Record<string, unknown>> {
  for await (const payload of parseSseStream(response)) {
    if (payload.trim() === '[DONE]') return;
    try {
      yield JSON.parse(payload) as Record<string, unknown>;
    } catch {
      // Skip malformed events, matching the Python providers.
    }
  }
}
