/** Ollama language model implementation (local server, no API key). */

import {
  LanguageModel,
  type ChatCompleteOptions,
  type LanguageModelConfig,
} from './base.js';
import {
  ChatCompletion,
  ChatCompletionChunk,
  DeltaMessage,
  Message,
  type ChatMessage,
} from '../../types/response.js';
import type { Model } from '../../types/model.js';
import type { Tool, ToolCall } from '../../types/tools.js';
import { parseNdjsonStream, safeText } from '../../utils/http.js';

/**
 * Default context window. Esperanto overrides Ollama's native 2048 default to
 * keep provider hot-swap working for typical chat workloads (see Python
 * provider, issues #107/#101). Override via config `numCtx`.
 */
const DEFAULT_NUM_CTX = 8192;

const VALID_ROLES = new Set(['user', 'assistant', 'system', 'tool']);

function generateToolCallId(): string {
  return `call_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export class OllamaLanguageModel extends LanguageModel {
  readonly provider = 'ollama';

  constructor(modelName?: string, config: LanguageModelConfig = {}) {
    super(modelName, config);

    // Ollama needs no API key; only a base URL.
    this.baseUrl = this.normalizeBaseUrl(
      this.baseUrl ??
        process.env.OLLAMA_BASE_URL ??
        process.env.OLLAMA_API_BASE ??
        'http://localhost:11434',
    );
  }

  protected getDefaultModel(): string {
    return 'gemma2';
  }

  private getHeaders(): Record<string, string> {
    return { 'Content-Type': 'application/json' };
  }

  /** Parse Ollama error payloads into a normalized error. */
  private async handleError(response: Response): Promise<void> {
    if (response.status >= 400) {
      let message: string;
      const text = await safeText(response);
      try {
        const data = JSON.parse(text) as { error?: string };
        message = data.error ?? `HTTP ${response.status}`;
      } catch {
        message = `HTTP ${response.status}: ${text}`;
      }
      throw new Error(`Ollama API error: ${message}`);
    }
  }

  /** Resolve the num_ctx option (config override, hot-swap-first default). */
  private resolveNumCtx(): number {
    const fromConfig = this.config.numCtx ?? this.config.num_ctx;
    return typeof fromConfig === 'number' ? fromConfig : DEFAULT_NUM_CTX;
  }

  /** Resolve keep_alive from config (only sent when explicitly provided). */
  private resolveKeepAlive(): unknown {
    return this.config.keepAlive ?? this.config.keep_alive ?? null;
  }

  /** Convert Esperanto tools to Ollama (OpenAI-style) format. */
  private convertTools(tools: Tool[] | null): Array<Record<string, unknown>> | null {
    if (!tools || tools.length === 0) return null;
    return tools.map((tool) => ({
      type: tool.type,
      function: {
        name: tool.function.name,
        description: tool.function.description,
        parameters: tool.function.parameters,
      },
    }));
  }

  /**
   * Convert messages to Ollama format: assistant toolCalls carry arguments as
   * objects (not JSON strings) and tool results only need role + content.
   */
  private convertMessages(messages: ChatMessage[]): Array<Record<string, unknown>> {
    const converted: Array<Record<string, unknown>> = [];

    for (const msg of messages) {
      const role = msg.role;

      if (role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
        const toolCalls = msg.toolCalls.map((tc) => {
          let args: unknown;
          try {
            args = JSON.parse(tc.function.arguments || '{}');
          } catch {
            args = {};
          }
          return {
            function: {
              name: tc.function.name,
              arguments: args, // Ollama expects an object, not a string
            },
          };
        });

        converted.push({
          role: 'assistant',
          content: msg.content ?? '',
          tool_calls: toolCalls,
        });
      } else if (role === 'tool') {
        // Ollama expects the tool result content as a string.
        converted.push({ role: 'tool', content: msg.content ?? '' });
      } else {
        converted.push({ role, content: msg.content ?? '' });
      }
    }

    return converted;
  }

  private validateMessages(messages: ChatMessage[]): void {
    if (!messages || messages.length === 0) {
      throw new Error('Messages cannot be empty');
    }
    for (const message of messages) {
      if (!message.role) {
        throw new Error('Missing role in message');
      }
      if (!VALID_ROLES.has(message.role)) {
        throw new Error('Invalid role in message');
      }
      // Allow missing content on assistant (tool calls) and tool messages.
      if (
        message.content === undefined &&
        message.role !== 'assistant' &&
        message.role !== 'tool'
      ) {
        throw new Error('Missing content in message');
      }
    }
  }

  private buildPayload(
    messages: ChatMessage[],
    stream: boolean,
    options: ChatCompleteOptions,
  ): Record<string, unknown> {
    const maxTokens = this.resolveMaxTokens(options.maxTokens);
    const temperature = this.resolveTemperature(options.temperature);
    const topP = this.resolveTopP(options.topP);

    const ollamaOptions: Record<string, unknown> = {};
    if (temperature !== null && temperature !== undefined) {
      ollamaOptions.temperature = temperature;
    }
    if (topP !== null && topP !== undefined) {
      ollamaOptions.top_p = topP;
    }
    if (maxTokens !== null && maxTokens !== undefined) {
      // max_tokens maps to num_predict for Ollama.
      ollamaOptions.num_predict = maxTokens;
    }
    ollamaOptions.num_ctx = this.resolveNumCtx();

    const payload: Record<string, unknown> = {
      model: this.getModelName(),
      messages: this.convertMessages(messages),
      stream,
      options: ollamaOptions,
    };

    const keepAlive = this.resolveKeepAlive();
    if (keepAlive !== null && keepAlive !== undefined) {
      payload.keep_alive = keepAlive;
    }

    const structuredType = this.structured?.type;
    if (structuredType === 'json' || structuredType === 'json_object') {
      payload.format = 'json';
    }

    const tools = this.resolveTools(options.tools);
    if (tools && tools.length > 0) {
      payload.tools = this.convertTools(tools);
    }

    return payload;
  }

  /** Extract normalized tool calls from an Ollama message. */
  private extractToolCalls(
    message: Record<string, unknown>,
    withIndex: boolean,
  ): ToolCall[] | null {
    const rawToolCalls = message.tool_calls as Array<Record<string, unknown>> | undefined;
    if (!rawToolCalls || rawToolCalls.length === 0) return null;

    return rawToolCalls.map((tc, idx) => {
      const func = (tc.function ?? {}) as Record<string, unknown>;
      const args = func.arguments ?? {};
      const toolCall: ToolCall = {
        id: typeof tc.id === 'string' ? tc.id : generateToolCallId(),
        type: typeof tc.type === 'string' ? tc.type : 'function',
        function: {
          name: typeof func.name === 'string' ? func.name : '',
          arguments:
            typeof args === 'object' && args !== null ? JSON.stringify(args) : String(args),
        },
      };
      if (withIndex) toolCall.index = idx;
      return toolCall;
    });
  }

  /** Normalize an Ollama chat response into a ChatCompletion. */
  private normalizeResponse(data: Record<string, unknown>): ChatCompletion {
    const message = (data.message ?? {}) as Record<string, unknown>;
    const toolCalls = this.extractToolCalls(message, false);

    const num = (v: unknown): number => (typeof v === 'number' ? v : 0);
    const evalCount = num(data.eval_count);
    const promptEvalCount = num(data.prompt_eval_count);

    return new ChatCompletion({
      id: crypto.randomUUID(),
      choices: [
        {
          index: 0,
          message: new Message({
            role: typeof message.role === 'string' ? message.role : 'assistant',
            content: typeof message.content === 'string' ? message.content : '',
            // Ollama thinking models return a separate `thinking` field which
            // Message merges into <think> tags.
            thinking: typeof message.thinking === 'string' ? message.thinking : null,
            toolCalls,
          }),
          finishReason: toolCalls ? 'tool_calls' : 'stop',
        },
      ],
      model: typeof data.model === 'string' ? data.model : this.getModelName(),
      provider: this.provider,
      created: Math.floor(Date.now() / 1000),
      usage: {
        completionTokens: evalCount,
        promptTokens: promptEvalCount,
        totalTokens: evalCount + promptEvalCount,
      },
    });
  }

  /** Normalize an Ollama streaming chunk. */
  private normalizeChunk(data: Record<string, unknown>): ChatCompletionChunk {
    const message = (data.message ?? {}) as Record<string, unknown>;
    const toolCalls = this.extractToolCalls(message, true);

    let finishReason: string | null = null;
    if (data.done === true) {
      finishReason = toolCalls ? 'tool_calls' : 'stop';
    }

    return new ChatCompletionChunk({
      id: crypto.randomUUID(),
      choices: [
        {
          index: 0,
          delta: new DeltaMessage({
            role: typeof message.role === 'string' ? message.role : 'assistant',
            content: typeof message.content === 'string' ? message.content : '',
            thinking: typeof message.thinking === 'string' ? message.thinking : null,
            toolCalls,
          }),
          finishReason,
        },
      ],
      model: typeof data.model === 'string' ? data.model : this.getModelName(),
      created: Math.floor(Date.now() / 1000),
    });
  }

  async chatComplete(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): Promise<ChatCompletion> {
    this.validateMessages(messages);
    const payload = this.buildPayload(messages, false, options);

    const response = await this.request(`${this.baseUrl}/api/chat`, {
      json: payload,
      headers: this.getHeaders(),
      signal: options.signal,
    });
    await this.handleError(response);

    const data = (await response.json()) as Record<string, unknown>;
    const result = this.normalizeResponse(data);

    this.maybeValidateToolCalls(
      result,
      this.resolveTools(options.tools),
      options.validateToolCalls,
    );

    return result;
  }

  async *chatCompleteStream(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): AsyncGenerator<ChatCompletionChunk> {
    this.validateMessages(messages);
    const payload = this.buildPayload(messages, true, options);

    const response = await this.request(`${this.baseUrl}/api/chat`, {
      json: payload,
      headers: this.getHeaders(),
      signal: options.signal,
    });
    await this.handleError(response);

    for await (const line of parseNdjsonStream(response)) {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(line) as Record<string, unknown>;
      } catch {
        continue;
      }
      yield this.normalizeChunk(data);
    }
  }

  async listModels(): Promise<Model[]> {
    const response = await this.request(`${this.baseUrl}/api/tags`, {
      headers: this.getHeaders(),
    });
    await this.handleError(response);

    const data = (await response.json()) as { models?: Array<Record<string, unknown>> };
    return (data.models ?? []).map((model) => ({
      id: typeof model.name === 'string' ? model.name : '',
      ownedBy: 'Ollama',
      contextWindow: 32768, // Default context window for most Ollama models
    }));
  }
}
