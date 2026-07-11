/** Groq language model provider (OpenAI-compatible API). */

import type { Model } from '../../types/model.js';
import type {
  ChatCompletion,
  ChatCompletionChunk,
  ChatMessage,
} from '../../types/response.js';
import {
  DEFAULT_MAX_TOKENS,
  LanguageModel,
  type ChatCompleteOptions,
  type LanguageModelConfig,
} from './base.js';
import {
  normalizeChunk,
  normalizeCompletion,
  sseJsonEvents,
  toolsToWire,
  toWireMessages,
} from './openai-common.js';

/** Groq language model implementation. */
export class GroqLanguageModel extends LanguageModel {
  constructor(modelName?: string, config: LanguageModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.GROQ_API_KEY;
    if (!this.apiKey) {
      throw new Error('Groq API key not found');
    }
    // Groq's OpenAI-compatible API endpoint (fixed, matching the Python provider)
    this.baseUrl = 'https://api.groq.com/openai/v1';
  }

  get provider(): string {
    return 'groq';
  }

  protected getDefaultModel(): string {
    return 'mixtral-8x7b-32768';
  }

  private getHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  private buildPayload(
    messages: ChatMessage[],
    options: ChatCompleteOptions,
    stream: boolean,
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      model: this.getModelName(),
      messages: toWireMessages(messages),
      stream,
    };

    // Skip max_tokens when it's the instance default (850) and was not
    // explicitly supplied as a per-call override.
    const maxTokensExplicit = options.maxTokens !== undefined;
    const maxTokens = this.resolveMaxTokens(options.maxTokens);
    if (maxTokens !== DEFAULT_MAX_TOKENS || maxTokensExplicit) {
      payload.max_tokens = maxTokens;
    }
    payload.temperature = this.resolveTemperature(options.temperature);
    payload.top_p = this.resolveTopP(options.topP);

    if (this.structured) {
      if (typeof this.structured !== 'object') {
        throw new TypeError('structured parameter must be a dictionary');
      }
      const type = this.structured.type;
      if (type === 'json' || type === 'json_object') {
        payload.response_format = { type: 'json_object' };
      }
    }

    const tools = this.resolveTools(options.tools);
    const toolChoice = this.resolveToolChoice(options.toolChoice);
    const parallel = this.resolveParallelToolCalls(options.parallelToolCalls);
    if (tools && tools.length > 0) payload.tools = toolsToWire(tools, true);
    if (toolChoice !== null) payload.tool_choice = toolChoice;
    if (parallel !== null) payload.parallel_tool_calls = parallel;
    return payload;
  }

  async chatComplete(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): Promise<ChatCompletion> {
    const response = await this.request(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.getHeaders(),
      json: this.buildPayload(messages, options, false),
      signal: options.signal,
    });
    await this.raiseForStatus(response, 'Groq');

    const result = normalizeCompletion(
      (await response.json()) as Record<string, unknown>,
      this.provider,
    );
    this.maybeValidateToolCalls(result, this.resolveTools(options.tools), options.validateToolCalls);
    return result;
  }

  async *chatCompleteStream(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): AsyncGenerator<ChatCompletionChunk> {
    const response = await this.request(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.getHeaders(),
      json: this.buildPayload(messages, options, true),
      signal: options.signal,
    });
    await this.raiseForStatus(response, 'Groq');

    for await (const chunk of sseJsonEvents(response)) {
      yield normalizeChunk(chunk);
    }
  }

  async listModels(): Promise<Model[]> {
    const response = await this.request(`${this.baseUrl}/models`, {
      headers: this.getHeaders(),
    });
    await this.raiseForStatus(response, 'Groq');

    const data = (await response.json()) as { data?: Record<string, unknown>[] };
    return (data.data ?? [])
      .filter((model) => typeof model.id === 'string')
      .map((model) => ({
        id: model.id as string,
        ownedBy: 'Groq',
        // All Groq models currently support 128k context
        contextWindow: 128000,
      }));
  }
}
