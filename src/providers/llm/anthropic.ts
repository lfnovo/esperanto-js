/** Anthropic language model implementation. */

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
import type { Tool, ToolCall, ToolChoice } from '../../types/tools.js';
import { safeText } from '../../utils/http.js';
import { parseSseStream } from '../../utils/http.js';

const ANTHROPIC_VERSION = '2023-06-01';

export class AnthropicLanguageModel extends LanguageModel {
  readonly provider = 'anthropic';

  constructor(modelName?: string, config: LanguageModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.ANTHROPIC_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Anthropic API key not found. Set the ANTHROPIC_API_KEY environment variable.',
      );
    }

    this.baseUrl = this.normalizeBaseUrl(this.baseUrl ?? 'https://api.anthropic.com/v1');
  }

  protected getDefaultModel(): string {
    return 'claude-3-7-sonnet-20250219';
  }

  private getHeaders(): Record<string, string> {
    return {
      'x-api-key': this.apiKey ?? '',
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type': 'application/json',
    };
  }

  /** Parse Anthropic error payloads into a normalized error. */
  private async handleError(response: Response): Promise<void> {
    if (response.status >= 400) {
      let message: string;
      const text = await safeText(response);
      try {
        const data = JSON.parse(text) as { error?: { message?: string } };
        message = data.error?.message ?? `HTTP ${response.status}`;
      } catch {
        message = `HTTP ${response.status}: ${text}`;
      }
      throw new Error(`Anthropic API error: ${message}`);
    }
  }

  /** Convert Esperanto tools to Anthropic format. */
  private convertTools(tools: Tool[] | null): Array<Record<string, unknown>> | null {
    if (!tools || tools.length === 0) return null;
    return tools.map((tool) => ({
      name: tool.function.name,
      description: tool.function.description,
      input_schema: tool.function.parameters,
    }));
  }

  /** Convert toolChoice / parallelToolCalls to Anthropic's tool_choice. */
  private convertToolChoice(
    toolChoice: ToolChoice | null,
    parallelToolCalls: boolean | null,
  ): Record<string, unknown> | null {
    if (toolChoice === null && parallelToolCalls === null) return null;

    const result: Record<string, unknown> = {};

    if (toolChoice === 'auto') {
      result.type = 'auto';
    } else if (toolChoice === 'required') {
      result.type = 'any';
    } else if (toolChoice === 'none') {
      // Anthropic doesn't have a direct "none" equivalent; omit tool_choice.
      return null;
    } else if (toolChoice && typeof toolChoice === 'object') {
      const toolName = toolChoice.function?.name;
      if (toolName) {
        result.type = 'tool';
        result.name = toolName;
      }
    } else if (toolChoice !== null && toolChoice !== undefined) {
      result.type = String(toolChoice);
    }

    if (parallelToolCalls === false) {
      result.disable_parallel_tool_use = true;
    }

    return Object.keys(result).length > 0 ? result : null;
  }

  /**
   * Convert messages to Anthropic format: system messages extracted, tool
   * results become tool_result blocks and assistant toolCalls become tool_use.
   */
  private prepareMessages(messages: ChatMessage[]): {
    system: string | null;
    formatted: Array<Record<string, unknown>>;
  } {
    let system: string | null = null;
    const formatted: Array<Record<string, unknown>> = [];

    for (const msg of messages) {
      const role = msg.role ?? '';

      if (role === 'system') {
        system = msg.content ?? null;
      } else if (role === 'tool') {
        formatted.push({
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: msg.toolCallId,
              content: msg.content ?? '',
            },
          ],
        });
      } else if (role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
        const content: Array<Record<string, unknown>> = [];
        if (msg.content) {
          content.push({ type: 'text', text: msg.content });
        }
        for (const tc of msg.toolCalls) {
          let args: unknown;
          try {
            args = JSON.parse(tc.function.arguments || '{}');
          } catch {
            args = {};
          }
          content.push({
            type: 'tool_use',
            id: tc.id,
            name: tc.function.name,
            input: args,
          });
        }
        formatted.push({ role: 'assistant', content });
      } else {
        formatted.push({
          role: role === 'assistant' ? 'assistant' : 'user',
          content: msg.content ?? '',
        });
      }
    }

    return { system, formatted };
  }

  /** Map an Anthropic stop_reason to the standard finish_reason. */
  private mapStopReason(stopReason: string): string {
    if (stopReason === 'tool_use') return 'tool_calls';
    if (stopReason === 'end_turn') return 'stop';
    return stopReason;
  }

  private buildPayload(
    messages: ChatMessage[],
    stream: boolean,
    options: ChatCompleteOptions,
  ): Record<string, unknown> {
    const { system, formatted } = this.prepareMessages(messages);

    const maxTokens = this.resolveMaxTokens(options.maxTokens);
    const temperature = this.resolveTemperature(options.temperature);
    const topP = this.resolveTopP(options.topP);

    const payload: Record<string, unknown> = {
      model: this.getModelName(),
      messages: formatted,
      max_tokens: maxTokens || 1024,
    };

    if (system) payload.system = system;

    // Anthropic rejects requests setting both temperature and top_p. When both
    // resolve to a value, temperature wins and top_p is silently dropped.
    if (temperature !== null && temperature !== undefined) {
      payload.temperature = Math.max(0.0, Math.min(1.0, temperature));
    } else if (topP !== null && topP !== undefined) {
      payload.top_p = topP;
    }

    if (stream) payload.stream = true;

    const tools = this.resolveTools(options.tools);
    if (tools && tools.length > 0) {
      payload.tools = this.convertTools(tools);
    }

    const toolChoice = this.convertToolChoice(
      this.resolveToolChoice(options.toolChoice),
      this.resolveParallelToolCalls(options.parallelToolCalls),
    );
    if (toolChoice) payload.tool_choice = toolChoice;

    return payload;
  }

  /** Normalize an Anthropic response body into a ChatCompletion. */
  private normalizeResponse(data: Record<string, unknown>): ChatCompletion {
    const created = Math.floor(Date.now() / 1000);
    const blocks = (data.content ?? []) as Array<Record<string, unknown>>;

    const textParts: string[] = [];
    const toolCalls: ToolCall[] = [];

    for (const block of blocks) {
      if (block.type === 'text') {
        textParts.push(typeof block.text === 'string' ? block.text : '');
      } else if (block.type === 'tool_use') {
        const input = block.input ?? {};
        toolCalls.push({
          id: typeof block.id === 'string' ? block.id : crypto.randomUUID(),
          type: 'function',
          function: {
            name: typeof block.name === 'string' ? block.name : '',
            arguments: typeof input === 'object' ? JSON.stringify(input) : String(input),
          },
        });
      }
    }

    const usage = (data.usage ?? {}) as Record<string, unknown>;
    const inputTokens = typeof usage.input_tokens === 'number' ? usage.input_tokens : 0;
    const outputTokens = typeof usage.output_tokens === 'number' ? usage.output_tokens : 0;

    return new ChatCompletion({
      id: typeof data.id === 'string' ? data.id : crypto.randomUUID(),
      choices: [
        {
          index: 0,
          message: new Message({
            content: textParts.length > 0 ? textParts.join('') : null,
            role: 'assistant',
            toolCalls: toolCalls.length > 0 ? toolCalls : null,
          }),
          finishReason: this.mapStopReason(
            typeof data.stop_reason === 'string' ? data.stop_reason : 'stop',
          ),
        },
      ],
      created,
      model: typeof data.model === 'string' ? data.model : this.getModelName(),
      provider: this.provider,
      usage: {
        completionTokens: outputTokens,
        promptTokens: inputTokens,
        totalTokens: inputTokens + outputTokens,
      },
    });
  }

  /** Normalize an Anthropic stream event to a chunk (null when skipped). */
  private normalizeStreamEvent(event: Record<string, unknown>): ChatCompletionChunk | null {
    const eventType = event.type;
    const created = Math.floor(Date.now() / 1000);

    if (eventType === 'content_block_start') {
      const contentBlock = (event.content_block ?? {}) as Record<string, unknown>;
      if (contentBlock.type === 'tool_use') {
        const blockIndex = typeof event.index === 'number' ? event.index : 0;
        return new ChatCompletionChunk({
          id: crypto.randomUUID(),
          choices: [
            {
              index: 0,
              delta: new DeltaMessage({
                content: null,
                role: 'assistant',
                toolCalls: [
                  {
                    id: typeof contentBlock.id === 'string' ? contentBlock.id : '',
                    type: 'function',
                    function: {
                      name: typeof contentBlock.name === 'string' ? contentBlock.name : '',
                      arguments: '',
                    },
                    index: blockIndex,
                  },
                ],
              }),
              finishReason: null,
            },
          ],
          created,
          model: this.getModelName(),
        });
      }
      return null;
    }

    if (eventType === 'content_block_delta') {
      const delta = (event.delta ?? {}) as Record<string, unknown>;

      if (delta.type === 'text_delta' || 'text' in delta) {
        return new ChatCompletionChunk({
          id: crypto.randomUUID(),
          choices: [
            {
              index: 0,
              delta: new DeltaMessage({
                content: typeof delta.text === 'string' ? delta.text : '',
                role: 'assistant',
              }),
              finishReason: null,
            },
          ],
          created,
          model: this.getModelName(),
        });
      }

      if (delta.type === 'input_json_delta') {
        const blockIndex = typeof event.index === 'number' ? event.index : 0;
        return new ChatCompletionChunk({
          id: crypto.randomUUID(),
          choices: [
            {
              index: 0,
              delta: new DeltaMessage({
                content: null,
                role: 'assistant',
                toolCalls: [
                  {
                    id: '',
                    type: 'function',
                    function: {
                      name: '',
                      arguments:
                        typeof delta.partial_json === 'string' ? delta.partial_json : '',
                    },
                    index: blockIndex,
                  },
                ],
              }),
              finishReason: null,
            },
          ],
          created,
          model: this.getModelName(),
        });
      }
      return null;
    }

    if (eventType === 'message_delta') {
      const delta = (event.delta ?? {}) as Record<string, unknown>;
      const stopReason = typeof delta.stop_reason === 'string' ? delta.stop_reason : 'stop';
      return new ChatCompletionChunk({
        id: crypto.randomUUID(),
        choices: [
          {
            index: 0,
            delta: new DeltaMessage({ content: null, role: 'assistant' }),
            finishReason: this.mapStopReason(stopReason),
          },
        ],
        created,
        model: this.getModelName(),
      });
    }

    // Ignore message_start, content_block_stop, message_stop, ping, ...
    return null;
  }

  async chatComplete(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): Promise<ChatCompletion> {
    const payload = this.buildPayload(messages, false, options);

    const response = await this.request(`${this.baseUrl}/messages`, {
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
    const payload = this.buildPayload(messages, true, options);

    const response = await this.request(`${this.baseUrl}/messages`, {
      json: payload,
      headers: this.getHeaders(),
      signal: options.signal,
    });
    await this.handleError(response);

    for await (const data of parseSseStream(response)) {
      if (data.trim() === '[DONE]') return;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(data) as Record<string, unknown>;
      } catch {
        continue;
      }
      const chunk = this.normalizeStreamEvent(event);
      if (chunk) yield chunk;
    }
  }

  async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/models`, {
        headers: this.getHeaders(),
      });
      await this.handleError(response);

      const data = (await response.json()) as { data?: Array<Record<string, unknown>> };
      return (data.data ?? []).map((model) => ({
        id: typeof model.id === 'string' ? model.id : '',
        ownedBy: 'Anthropic',
        contextWindow: typeof model.max_tokens === 'number' ? model.max_tokens : 200000,
      }));
    } catch {
      // Fallback to known models if the API call fails.
      return [
        { id: 'claude-3-7-sonnet-20250219', ownedBy: 'Anthropic', contextWindow: 200000 },
        { id: 'claude-3-opus-20240229', ownedBy: 'Anthropic', contextWindow: 200000 },
        { id: 'claude-3-sonnet-20240229', ownedBy: 'Anthropic', contextWindow: 200000 },
        { id: 'claude-3-haiku-20240307', ownedBy: 'Anthropic', contextWindow: 200000 },
      ];
    }
  }
}
