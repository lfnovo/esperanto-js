/** OpenAI language model provider. */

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
  transformMessagesForO1,
  type WireMessage,
} from './openai-common.js';

/** OpenAI language model implementation. */
export class OpenAILanguageModel extends LanguageModel {
  constructor(modelName?: string, config: LanguageModelConfig = {}) {
    super(modelName, config);
    this.resolveAccess();
  }

  /** Resolve API key and base URL. Subclasses override for their own env vars. */
  protected resolveAccess(): void {
    this.apiKey = this.apiKey ?? process.env.OPENAI_API_KEY;
    if (!this.apiKey) {
      throw new Error('OpenAI API key not found');
    }
    this.baseUrl = this.normalizeBaseUrl(
      this.baseUrl ?? process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1',
    );
  }

  get provider(): string {
    return 'openai';
  }

  protected getDefaultModel(): string {
    return 'gpt-4o-mini';
  }

  /** Label used in error messages. */
  protected errorLabel(): string {
    return 'OpenAI';
  }

  protected getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
    if (this.organization) {
      headers['OpenAI-Organization'] = this.organization;
    }
    return headers;
  }

  /** Whether the current model is a reasoning model (o1/o3/o4/gpt-5 series). */
  protected isReasoningModel(): boolean {
    const model = this.getModelName();
    return (
      model.startsWith('o1') ||
      model.startsWith('o3') ||
      model.startsWith('o4') ||
      model.startsWith('gpt-5')
    );
  }

  /** Whether tool definitions should include the OpenAI-specific strict flag. */
  protected includeToolStrict(): boolean {
    return true;
  }

  /** Apply structured output configuration to the request params. */
  protected applyStructured(params: Record<string, unknown>): void {
    if (!this.structured) return;
    if (typeof this.structured !== 'object') {
      throw new TypeError('structured parameter must be a dictionary');
    }
    const type = this.structured.type;
    if (type === 'json' || type === 'json_object') {
      params.response_format = { type: 'json_object' };
    }
  }

  /** Build generation parameters, handling reasoning-model quirks. */
  protected buildApiParams(options: ChatCompleteOptions): Record<string, unknown> {
    const params: Record<string, unknown> = {};
    const reasoning = this.isReasoningModel();
    const maxTokensExplicit = options.maxTokens !== undefined;
    const maxTokens = this.resolveMaxTokens(options.maxTokens);

    // Skip max_tokens when it's the instance default (850) on a reasoning
    // model AND was not explicitly supplied as a per-call override.
    const skipMaxTokens = reasoning && maxTokens === DEFAULT_MAX_TOKENS && !maxTokensExplicit;
    if (!skipMaxTokens) {
      params[reasoning ? 'max_completion_tokens' : 'max_tokens'] = maxTokens;
    }
    if (!reasoning) {
      params.temperature = this.resolveTemperature(options.temperature);
      params.top_p = this.resolveTopP(options.topP);
    }
    this.applyStructured(params);
    return params;
  }

  /** Convert messages to wire format, applying model-specific transforms. */
  protected prepareMessages(messages: ChatMessage[]): WireMessage[] {
    const wire = toWireMessages(messages);
    return this.isReasoningModel() ? transformMessagesForO1(wire) : wire;
  }

  protected buildPayload(
    messages: ChatMessage[],
    options: ChatCompleteOptions,
    stream: boolean,
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      model: this.getModelName(),
      messages: this.prepareMessages(messages),
      stream,
      ...this.buildApiParams(options),
    };

    const tools = this.resolveTools(options.tools);
    const toolChoice = this.resolveToolChoice(options.toolChoice);
    const parallel = this.resolveParallelToolCalls(options.parallelToolCalls);
    if (tools && tools.length > 0) {
      payload.tools = toolsToWire(tools, this.includeToolStrict());
    }
    if (toolChoice !== null) payload.tool_choice = toolChoice;
    if (parallel !== null) payload.parallel_tool_calls = parallel;
    return payload;
  }

  protected chatEndpoint(): string {
    return `${this.baseUrl}/chat/completions`;
  }

  protected normalize(data: Record<string, unknown>): ChatCompletion {
    return normalizeCompletion(data, this.provider);
  }

  protected normalizeStreamChunk(data: Record<string, unknown>): ChatCompletionChunk {
    return normalizeChunk(data);
  }

  async chatComplete(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): Promise<ChatCompletion> {
    const payload = this.buildPayload(messages, options, false);
    const response = await this.request(this.chatEndpoint(), {
      method: 'POST',
      headers: this.getHeaders(),
      json: payload,
      signal: options.signal,
    });
    await this.raiseForStatus(response, this.errorLabel());

    const result = this.normalize((await response.json()) as Record<string, unknown>);
    this.maybeValidateToolCalls(result, this.resolveTools(options.tools), options.validateToolCalls);
    return result;
  }

  async *chatCompleteStream(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): AsyncGenerator<ChatCompletionChunk> {
    const payload = this.buildPayload(messages, options, true);
    const response = await this.request(this.chatEndpoint(), {
      method: 'POST',
      headers: this.getHeaders(),
      json: payload,
      signal: options.signal,
    });
    await this.raiseForStatus(response, this.errorLabel());

    for await (const chunk of sseJsonEvents(response)) {
      yield this.normalizeStreamChunk(chunk);
    }
  }

  async listModels(): Promise<Model[]> {
    const response = await this.request(`${this.baseUrl}/models`, {
      headers: this.getHeaders(),
    });
    await this.raiseForStatus(response, this.errorLabel());

    const data = (await response.json()) as { data?: Record<string, unknown>[] };
    return (data.data ?? [])
      .filter((model) => typeof model.id === 'string' && model.id.startsWith('gpt'))
      .map((model) => ({
        id: model.id as string,
        ownedBy: typeof model.owned_by === 'string' ? model.owned_by : 'openai',
        contextWindow: typeof model.context_window === 'number' ? model.context_window : null,
      }));
  }
}
