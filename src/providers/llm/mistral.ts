/** Mistral language model provider. */

import type { Model } from '../../types/model.js';
import type {
  ChatCompletion,
  ChatCompletionChunk,
  ChatMessage,
} from '../../types/response.js';
import {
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

export const MISTRAL_DEFAULT_MODEL_NAME = 'mistral-large-latest';

/** Fallback model list when the models endpoint is unavailable. */
const KNOWN_MODELS: Model[] = [
  { id: 'open-mistral-7b', ownedBy: 'mistralai', contextWindow: 32000 },
  { id: 'open-mixtral-8x7b', ownedBy: 'mistralai', contextWindow: 32000 },
  { id: 'mistral-small-latest', ownedBy: 'mistralai', contextWindow: 32000 },
  { id: 'mistral-medium-latest', ownedBy: 'mistralai', contextWindow: 32000 },
  { id: 'mistral-large-latest', ownedBy: 'mistralai', contextWindow: 32000 },
];

/** Mistral language model implementation. */
export class MistralLanguageModel extends LanguageModel {
  constructor(modelName?: string, config: LanguageModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.MISTRAL_API_KEY;
    if (!this.apiKey) {
      throw new Error('Mistral API key not found. Set MISTRAL_API_KEY environment variable.');
    }
    this.baseUrl = this.normalizeBaseUrl(this.baseUrl ?? 'https://api.mistral.ai/v1');
  }

  get provider(): string {
    return 'mistral';
  }

  protected getDefaultModel(): string {
    return MISTRAL_DEFAULT_MODEL_NAME;
  }

  private getHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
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
      temperature: this.resolveTemperature(options.temperature),
      top_p: this.resolveTopP(options.topP),
      max_tokens: this.resolveMaxTokens(options.maxTokens),
    };

    // Mistral-specific config passthrough
    if (this.config.safePrompt !== undefined && this.config.safePrompt !== null) {
      payload.safe_prompt = this.config.safePrompt;
    }
    if (this.config.randomSeed !== undefined && this.config.randomSeed !== null) {
      payload.random_seed = this.config.randomSeed;
    }

    if (this.structured && typeof this.structured === 'object') {
      const type = this.structured.type;
      if (type === 'json' || type === 'json_object') {
        payload.response_format = { type: 'json_object' };
      }
    }

    const tools = this.resolveTools(options.tools);
    const toolChoice = this.resolveToolChoice(options.toolChoice);
    const parallel = this.resolveParallelToolCalls(options.parallelToolCalls);
    // Mistral tool definitions do not include the OpenAI-specific strict flag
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
    await this.raiseForStatus(response, 'Mistral');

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
    await this.raiseForStatus(response, 'Mistral');

    for await (const chunk of sseJsonEvents(response)) {
      yield normalizeChunk(chunk);
    }
  }

  async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/models`, {
        headers: this.getHeaders(),
      });
      await this.raiseForStatus(response, 'Mistral');

      const data = (await response.json()) as { data?: Record<string, unknown>[] };
      return (data.data ?? [])
        .filter((model) => typeof model.id === 'string')
        .map((model) => ({
          id: model.id as string,
          ownedBy: typeof model.owned_by === 'string' ? model.owned_by : 'mistralai',
          // Context window not provided in the API response
          contextWindow: null,
        }));
    } catch {
      // Fall back to a known list if the API call fails
      return KNOWN_MODELS.map((model) => ({ ...model }));
    }
  }
}
