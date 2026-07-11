/** Cohere language model implementation (native v2 chat API). */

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
import { parseSseStream, safeText } from '../../utils/http.js';

/**
 * Cohere-specific request fields that pass through from config without an
 * analog on other Esperanto providers (built-in RAG / citations / connectors).
 */
const COHERE_PASSTHROUGH_FIELDS = ['documents', 'citation_options', 'connectors'] as const;

export class CohereLanguageModel extends LanguageModel {
  readonly provider = 'cohere';

  constructor(modelName?: string, config: LanguageModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.COHERE_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Cohere API key not found. Set the COHERE_API_KEY environment variable.',
      );
    }

    // Cohere uses an unversioned host; endpoints carry the version.
    this.baseUrl = this.normalizeBaseUrl(this.baseUrl ?? 'https://api.cohere.com');
  }

  protected getDefaultModel(): string {
    return 'command-a-03-2025';
  }

  private getHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  /** Parse Cohere error payloads into a normalized error. */
  private async handleError(response: Response): Promise<void> {
    if (response.status >= 400) {
      let message: string;
      const text = await safeText(response);
      try {
        const data = JSON.parse(text) as { message?: string; error?: string };
        message = data.message ?? data.error ?? `HTTP ${response.status}`;
      } catch {
        message = `HTTP ${response.status}: ${text}`;
      }
      throw new Error(`Cohere API error: ${message}`);
    }
  }

  /** Convert Esperanto tools to Cohere v2 (OpenAI-style) format. */
  private convertTools(tools: Tool[] | null): Array<Record<string, unknown>> | null {
    if (!tools || tools.length === 0) return null;
    return tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.function.name,
        description: tool.function.description,
        parameters: tool.function.parameters,
      },
    }));
  }

  /**
   * Convert toolChoice to Cohere format. Cohere v2 only supports REQUIRED and
   * NONE (uppercase); "auto" maps to omitting the field. Specific-tool forcing
   * is not supported, so it falls back to REQUIRED.
   */
  private convertToolChoice(toolChoice: ToolChoice | null): string | null {
    if (toolChoice === null || toolChoice === undefined || toolChoice === 'auto') return null;
    if (toolChoice === 'required') return 'REQUIRED';
    if (toolChoice === 'none') return 'NONE';
    if (typeof toolChoice === 'object') return 'REQUIRED';
    return String(toolChoice).toUpperCase();
  }

  /** Convert Esperanto/OpenAI messages to Cohere v2 messages. */
  private formatMessages(messages: ChatMessage[]): Array<Record<string, unknown>> {
    const formatted: Array<Record<string, unknown>> = [];

    for (const msg of messages) {
      const role = msg.role ?? '';

      if (role === 'tool') {
        formatted.push({
          role: 'tool',
          tool_call_id: msg.toolCallId,
          content: msg.content ?? '',
        });
      } else if (role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
        const toolCalls = msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: {
            name: tc.function.name,
            // Cohere expects arguments as a JSON string (same as Esperanto).
            arguments:
              typeof tc.function.arguments === 'string'
                ? tc.function.arguments
                : JSON.stringify(tc.function.arguments),
          },
        }));

        const assistantMsg: Record<string, unknown> = {
          role: 'assistant',
          tool_calls: toolCalls,
        };
        // Cohere uses tool_plan to carry the assistant's pre-tool reasoning.
        if (msg.content) assistantMsg.tool_plan = msg.content;
        formatted.push(assistantMsg);
      } else {
        formatted.push({
          role: role === 'assistant' ? 'assistant' : role || 'user',
          content: msg.content ?? '',
        });
      }
    }

    return formatted;
  }

  private buildPayload(
    messages: ChatMessage[],
    stream: boolean,
    options: ChatCompleteOptions,
  ): Record<string, unknown> {
    const maxTokens = this.resolveMaxTokens(options.maxTokens);
    const temperature = this.resolveTemperature(options.temperature);
    const topP = this.resolveTopP(options.topP);

    const payload: Record<string, unknown> = {
      model: this.getModelName(),
      messages: this.formatMessages(messages),
    };

    if (maxTokens !== null && maxTokens !== undefined) {
      payload.max_tokens = Math.trunc(maxTokens);
    }
    if (temperature !== null && temperature !== undefined) {
      payload.temperature = temperature;
    }
    // Cohere uses "p" for nucleus sampling (not "top_p").
    if (topP !== null && topP !== undefined) {
      payload.p = topP;
    }

    if (stream) payload.stream = true;

    const tools = this.resolveTools(options.tools);
    if (tools && tools.length > 0) {
      payload.tools = this.convertTools(tools);
      const cohereToolChoice = this.convertToolChoice(
        this.resolveToolChoice(options.toolChoice),
      );
      if (cohereToolChoice) payload.tool_choice = cohereToolChoice;
    }

    // JSON mode via structured output config.
    const structuredType = this.structured?.type;
    if (structuredType === 'json' || structuredType === 'json_object') {
      payload.response_format = { type: 'json_object' };
    }

    // Pass through Cohere-specific fields (documents/citations/connectors)
    // from config without altering the universal chatComplete signature.
    for (const field of COHERE_PASSTHROUGH_FIELDS) {
      if (field in this.config && this.config[field] !== null && this.config[field] !== undefined) {
        payload[field] = this.config[field];
      }
    }

    return payload;
  }

  /** Map a Cohere finish_reason to the Esperanto convention. */
  private mapFinishReason(cohereReason: string | null | undefined): string {
    if (!cohereReason) return 'stop';
    const mapping: Record<string, string> = {
      COMPLETE: 'stop',
      STOP_SEQUENCE: 'stop',
      MAX_TOKENS: 'length',
      TOOL_CALL: 'tool_calls',
    };
    return mapping[cohereReason] ?? cohereReason.toLowerCase();
  }

  /** Normalize a Cohere v2 chat response into a ChatCompletion. */
  private normalizeResponse(data: Record<string, unknown>): ChatCompletion {
    const created = Math.floor(Date.now() / 1000);
    const messageData = (data.message ?? {}) as Record<string, unknown>;
    const contentBlocks = (messageData.content ?? []) as Array<Record<string, unknown>>;

    const textParts: string[] = [];
    for (const block of contentBlocks) {
      if (block.type === 'text') {
        textParts.push(typeof block.text === 'string' ? block.text : '');
      }
    }

    const toolCalls: ToolCall[] = [];
    for (const tc of (messageData.tool_calls ?? []) as Array<Record<string, unknown>>) {
      const func = (tc.function ?? {}) as Record<string, unknown>;
      const rawArguments = func.arguments ?? '';
      toolCalls.push({
        id: typeof tc.id === 'string' ? tc.id : crypto.randomUUID(),
        type: 'function',
        function: {
          name: typeof func.name === 'string' ? func.name : '',
          arguments:
            typeof rawArguments === 'string' ? rawArguments : JSON.stringify(rawArguments),
        },
      });
    }

    const usageTokens = ((data.usage as Record<string, unknown> | undefined)?.tokens ??
      {}) as Record<string, unknown>;
    const promptTokens =
      typeof usageTokens.input_tokens === 'number' ? Math.trunc(usageTokens.input_tokens) : 0;
    const completionTokens =
      typeof usageTokens.output_tokens === 'number' ? Math.trunc(usageTokens.output_tokens) : 0;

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
          finishReason: this.mapFinishReason(
            typeof data.finish_reason === 'string' ? data.finish_reason : null,
          ),
        },
      ],
      created,
      model: this.getModelName(),
      provider: this.provider,
      usage: {
        completionTokens,
        promptTokens,
        totalTokens: promptTokens + completionTokens,
      },
    });
  }

  /**
   * Normalize a Cohere stream event into a ChatCompletionChunk. Handles
   * content-delta, tool-call-start, tool-call-delta and message-end; other
   * event types are skipped.
   */
  private normalizeStreamEvent(event: Record<string, unknown>): ChatCompletionChunk | null {
    const eventType = event.type;
    const delta = (event.delta ?? {}) as Record<string, unknown>;
    const message = (delta.message ?? {}) as Record<string, unknown>;
    const index = typeof event.index === 'number' ? event.index : 0;

    if (eventType === 'content-delta') {
      const content = (message.content ?? {}) as Record<string, unknown>;
      return this.textChunk(typeof content.text === 'string' ? content.text : '');
    }

    if (eventType === 'tool-call-start') {
      const tc = (message.tool_calls ?? {}) as Record<string, unknown>;
      const func = (tc.function ?? {}) as Record<string, unknown>;
      return this.toolChunk(
        typeof tc.id === 'string' ? tc.id : '',
        typeof func.name === 'string' ? func.name : '',
        typeof func.arguments === 'string' ? func.arguments : '',
        index,
      );
    }

    if (eventType === 'tool-call-delta') {
      const tc = (message.tool_calls ?? {}) as Record<string, unknown>;
      const func = (tc.function ?? {}) as Record<string, unknown>;
      return this.toolChunk(
        '',
        '',
        typeof func.arguments === 'string' ? func.arguments : '',
        index,
      );
    }

    if (eventType === 'message-end') {
      return new ChatCompletionChunk({
        id: crypto.randomUUID(),
        choices: [
          {
            index: 0,
            delta: new DeltaMessage({ content: null, role: 'assistant' }),
            finishReason: this.mapFinishReason(
              typeof delta.finish_reason === 'string' ? delta.finish_reason : null,
            ),
          },
        ],
        created: Math.floor(Date.now() / 1000),
        model: this.getModelName(),
      });
    }

    // Ignore message-start, content-start, content-end, tool-call-end, etc.
    return null;
  }

  private textChunk(text: string): ChatCompletionChunk {
    return new ChatCompletionChunk({
      id: crypto.randomUUID(),
      choices: [
        {
          index: 0,
          delta: new DeltaMessage({ content: text, role: 'assistant' }),
          finishReason: null,
        },
      ],
      created: Math.floor(Date.now() / 1000),
      model: this.getModelName(),
    });
  }

  private toolChunk(
    tcId: string,
    name: string,
    args: string,
    index: number,
  ): ChatCompletionChunk {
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
                id: tcId,
                type: 'function',
                function: { name, arguments: args },
                index,
              },
            ],
          }),
          finishReason: null,
        },
      ],
      created: Math.floor(Date.now() / 1000),
      model: this.getModelName(),
    });
  }

  async chatComplete(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): Promise<ChatCompletion> {
    const payload = this.buildPayload(messages, false, options);

    const response = await this.request(`${this.baseUrl}/v2/chat`, {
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

    const response = await this.request(`${this.baseUrl}/v2/chat`, {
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
      const response = await this.request(`${this.baseUrl}/v1/models?endpoint=chat`, {
        headers: this.getHeaders(),
      });
      await this.handleError(response);

      const data = (await response.json()) as { models?: Array<Record<string, unknown>> };
      return (data.models ?? []).map((model) => ({
        id: typeof model.name === 'string' ? model.name : '',
        ownedBy: 'cohere',
        contextWindow:
          typeof model.context_length === 'number' ? model.context_length : null,
        type: 'language' as const,
      }));
    } catch {
      return [
        {
          id: 'command-a-03-2025',
          ownedBy: 'cohere',
          contextWindow: 256000,
          type: 'language' as const,
        },
      ];
    }
  }
}
