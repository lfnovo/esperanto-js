/** Chat completion response types for Esperanto. */

import type { ToolCall } from './tools.js';

const THINK_PATTERN = /<think>([\s\S]*?)<\/think>/g;

/** Token usage statistics for a completion. */
export interface Usage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface MessageInit {
  content?: string | null;
  role?: string | null;
  toolCalls?: ToolCall[] | null;
  /**
   * Separate reasoning trace (e.g. from Ollama thinking models). When provided,
   * it is merged into `content` inside `<think>` tags so `thinking` and
   * `cleanedContent` behave consistently across providers.
   */
  thinking?: string | null;
}

/** A message in a chat completion. */
export class Message {
  readonly content: string | null;
  readonly role: string | null;
  readonly toolCalls: ToolCall[] | null;

  constructor(init: MessageInit = {}) {
    let content = init.content ?? null;
    if (init.thinking) {
      content = content
        ? `<think>${init.thinking}</think>\n\n${content}`
        : `<think>${init.thinking}</think>`;
    }
    this.content = content;
    this.role = init.role ?? null;
    this.toolCalls = init.toolCalls ?? null;
  }

  /**
   * Content inside `<think>...</think>` tags (reasoning trace), or null when
   * no thinking blocks are present. Multiple blocks are joined with `\n\n`.
   *
   * Useful for models like Qwen3 or DeepSeek R1 that include chain-of-thought
   * reasoning in their responses.
   */
  get thinking(): string | null {
    if (!this.content) return null;
    const matches = [...this.content.matchAll(THINK_PATTERN)]
      .map((m) => (m[1] ?? '').trim())
      .filter((m) => m.length > 0);
    return matches.length > 0 ? matches.join('\n\n') : null;
  }

  /** Content with `<think>...</think>` blocks removed (the actual response). */
  get cleanedContent(): string {
    if (!this.content) return '';
    return this.content
      .replace(THINK_PATTERN, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
}

/** A delta message in a streaming chat completion. */
export class DeltaMessage extends Message {}

/** A single choice in a chat completion. */
export interface Choice {
  index: number;
  message: Message;
  /** Reason why the model stopped generating (e.g. "stop", "length"). */
  finishReason: string | null;
}

/** A single choice in a streaming chat completion chunk. */
export interface StreamChoice {
  index: number;
  delta: DeltaMessage;
  finishReason: string | null;
}

export interface ChatCompletionInit {
  id: string;
  choices: Choice[];
  model: string;
  provider: string;
  created?: number | null;
  usage?: Usage | null;
  object?: string;
}

/** A chat completion response, normalized across providers. */
export class ChatCompletion {
  readonly id: string;
  readonly choices: Choice[];
  readonly model: string;
  readonly provider: string;
  readonly created: number | null;
  readonly usage: Usage | null;
  readonly object: string;

  constructor(init: ChatCompletionInit) {
    this.id = init.id;
    this.choices = init.choices;
    this.model = init.model;
    this.provider = init.provider;
    this.created = init.created ?? null;
    this.usage = init.usage ?? null;
    this.object = init.object ?? 'chat.completion';
  }

  /** The content of the first choice's message ("" when absent). */
  get content(): string {
    return this.choices[0]?.message.content ?? '';
  }
}

export interface ChatCompletionChunkInit {
  id: string;
  choices: StreamChoice[];
  model: string;
  created: number;
  object?: string;
}

/** A chunk of a streaming chat completion. */
export class ChatCompletionChunk {
  readonly id: string;
  readonly choices: StreamChoice[];
  readonly model: string;
  readonly created: number;
  readonly object: string;

  constructor(init: ChatCompletionChunkInit) {
    this.id = init.id;
    this.choices = init.choices;
    this.model = init.model;
    this.created = init.created;
    this.object = init.object ?? 'chat.completion.chunk';
  }
}

/**
 * A message sent to the model. Follows the OpenAI-style chat format; tool
 * results use `role: "tool"` with `toolCallId`.
 */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool' | (string & {});
  content?: string | null;
  /** Present on assistant messages that invoked tools. */
  toolCalls?: ToolCall[];
  /** Present on tool result messages (role "tool"). */
  toolCallId?: string;
  /** Optional name (e.g. for named participants or legacy function messages). */
  name?: string;
}
