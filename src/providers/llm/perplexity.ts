/** Perplexity AI language model provider. */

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

const KNOWN_MODELS = [
  'sonar-deep-research',
  'sonar-reasoning-pro',
  'sonar-reasoning',
  'sonar-pro',
  'sonar',
  'r1-1776',
];

/** Configuration for the Perplexity provider, including web-search options. */
export interface PerplexityLanguageModelConfig extends LanguageModelConfig {
  /** Restrict web search to these domains. */
  searchDomainFilter?: string[];
  /** Include images in search results. */
  returnImages?: boolean;
  /** Include related questions in the response. */
  returnRelatedQuestions?: boolean;
  /** Recency filter for web search (e.g. "week"). */
  searchRecencyFilter?: string;
  /** Additional web search options. */
  webSearchOptions?: Record<string, unknown>;
}

/** Perplexity AI language model implementation. */
export class PerplexityLanguageModel extends LanguageModel {
  searchDomainFilter?: string[];
  returnImages?: boolean;
  returnRelatedQuestions?: boolean;
  searchRecencyFilter?: string;
  webSearchOptions?: Record<string, unknown>;

  constructor(modelName?: string, config: PerplexityLanguageModelConfig = {}) {
    super(modelName, config);

    this.baseUrl = this.normalizeBaseUrl(
      this.baseUrl ?? process.env.PERPLEXITY_BASE_URL ?? 'https://api.perplexity.ai',
    );
    this.apiKey = this.apiKey ?? process.env.PERPLEXITY_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Perplexity API key not found. Set the PERPLEXITY_API_KEY environment variable.',
      );
    }

    this.searchDomainFilter = config.searchDomainFilter;
    this.returnImages = config.returnImages;
    this.returnRelatedQuestions = config.returnRelatedQuestions;
    this.searchRecencyFilter = config.searchRecencyFilter;
    this.webSearchOptions = config.webSearchOptions;
  }

  get provider(): string {
    return 'perplexity';
  }

  protected getDefaultModel(): string {
    return 'llama-3-sonar-large-32k-online';
  }

  private getHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  private getPerplexityParams(): Record<string, unknown> {
    const params: Record<string, unknown> = {};
    if (this.searchDomainFilter !== undefined) {
      params.search_domain_filter = this.searchDomainFilter;
    }
    if (this.returnImages !== undefined) params.return_images = this.returnImages;
    if (this.returnRelatedQuestions !== undefined) {
      params.return_related_questions = this.returnRelatedQuestions;
    }
    if (this.searchRecencyFilter !== undefined) {
      params.search_recency_filter = this.searchRecencyFilter;
    }
    if (this.webSearchOptions !== undefined) {
      params.web_search_options = this.webSearchOptions;
    }
    return params;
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

    // Perplexity uses "text" response format for structured JSON output
    if (this.structured) {
      if (typeof this.structured !== 'object') {
        throw new TypeError('structured parameter must be a dictionary');
      }
      const type = this.structured.type;
      if (type === 'json' || type === 'json_object') {
        payload.response_format = { type: 'text' };
      }
    }

    Object.assign(payload, this.getPerplexityParams());

    const tools = this.resolveTools(options.tools);
    const toolChoice = this.resolveToolChoice(options.toolChoice);
    const parallel = this.resolveParallelToolCalls(options.parallelToolCalls);
    // Perplexity tool support is uncertain; included for interface consistency
    if (tools && tools.length > 0) payload.tools = toolsToWire(tools, false);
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
    await this.raiseForStatus(response, 'Perplexity');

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
    await this.raiseForStatus(response, 'Perplexity');

    for await (const chunk of sseJsonEvents(response)) {
      yield normalizeChunk(chunk);
    }
  }

  /**
   * Perplexity doesn't expose a models endpoint; returns the known model list.
   */
  async listModels(): Promise<Model[]> {
    return KNOWN_MODELS.map((id) => ({
      id,
      ownedBy: 'Perplexity',
      contextWindow: null,
    }));
  }
}
