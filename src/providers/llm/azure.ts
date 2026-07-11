/** Azure OpenAI language model provider. */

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

/** Azure OpenAI language model implementation. */
export class AzureLanguageModel extends LanguageModel {
  azureEndpoint: string;
  apiVersion: string;
  /** For Azure, the model name is the deployment name. */
  deploymentName: string;

  constructor(modelName?: string, config: LanguageModelConfig = {}) {
    super(modelName, config);

    // Priority: config > modality env var > generic env var
    this.apiKey =
      this.apiKey ??
      process.env.AZURE_OPENAI_API_KEY_LLM ??
      process.env.AZURE_OPENAI_API_KEY;

    const endpoint =
      this.baseUrl ??
      (typeof this.config.azureEndpoint === 'string' ? this.config.azureEndpoint : undefined) ??
      process.env.AZURE_OPENAI_ENDPOINT_LLM ??
      process.env.AZURE_OPENAI_ENDPOINT;

    const apiVersion =
      (typeof this.config.apiVersion === 'string' ? this.config.apiVersion : undefined) ??
      process.env.AZURE_OPENAI_API_VERSION_LLM ??
      process.env.OPENAI_API_VERSION ?? // Backward compatibility
      process.env.AZURE_OPENAI_API_VERSION;

    if (!this.apiKey) {
      throw new Error(
        'Azure OpenAI API key not found. Set AZURE_OPENAI_API_KEY_LLM ' +
          'or AZURE_OPENAI_API_KEY environment variable, or provide in config.',
      );
    }
    if (!endpoint) {
      throw new Error(
        'Azure OpenAI endpoint not found. Set AZURE_OPENAI_ENDPOINT_LLM ' +
          'or AZURE_OPENAI_ENDPOINT environment variable, or provide in config.',
      );
    }
    if (!apiVersion) {
      throw new Error(
        'Azure OpenAI API version not found. Set AZURE_OPENAI_API_VERSION_LLM ' +
          'or AZURE_OPENAI_API_VERSION environment variable, or provide in config.',
      );
    }

    this.azureEndpoint = this.normalizeBaseUrl(endpoint) as string;
    this.apiVersion = apiVersion;

    this.deploymentName = this.getModelName();
    if (!this.deploymentName) {
      throw new Error('Azure OpenAI deployment name (modelName) not found');
    }
  }

  get provider(): string {
    return 'azure';
  }

  protected getDefaultModel(): string {
    // Azure requires an explicit deployment name; the constructor validates it.
    return '';
  }

  /** Azure doesn't have a models API endpoint — it uses deployments. */
  async listModels(): Promise<Model[]> {
    return [];
  }

  private getHeaders(): Record<string, string> {
    return {
      // Azure uses api-key, not Bearer
      'api-key': this.apiKey ?? '',
      'Content-Type': 'application/json',
    };
  }

  private buildUrl(path: string): string {
    return `${this.azureEndpoint}/openai/deployments/${this.deploymentName}/${path}?api-version=${this.apiVersion}`;
  }

  /** Whether the deployment is a reasoning model (o1/o3/o4/gpt-5 series). */
  private isReasoningModel(): boolean {
    const model = this.deploymentName.toLowerCase();
    return (
      model.startsWith('o1') ||
      model.startsWith('o3') ||
      model.startsWith('o4') ||
      model.startsWith('gpt-5')
    );
  }

  private buildApiParams(options: ChatCompleteOptions): Record<string, unknown> {
    const params: Record<string, unknown> = { model: this.deploymentName };
    const reasoning = this.isReasoningModel();
    const maxTokensExplicit = options.maxTokens !== undefined;
    const maxTokens = this.resolveMaxTokens(options.maxTokens);

    if (reasoning) {
      // Skip max_completion_tokens when it's the instance default (850) and
      // was not explicitly supplied as a per-call override.
      if (maxTokens !== DEFAULT_MAX_TOKENS || maxTokensExplicit) {
        params.max_completion_tokens = maxTokens;
      }
    } else {
      params.max_tokens = maxTokens;
      // Reasoning models don't support temperature/top_p
      params.temperature = this.resolveTemperature(options.temperature);
      params.top_p = this.resolveTopP(options.topP);
    }

    if (this.structured !== null) {
      if (typeof this.structured !== 'object') {
        throw new TypeError(
          `Invalid type for structured output: ${typeof this.structured}. Expected an object.`,
        );
      }
      const type = this.structured.type;
      if (type === 'json' || type === 'json_object') {
        params.response_format = { type: 'json_object' };
      } else {
        throw new TypeError(
          `Invalid 'type' in structured output: ${String(type)}. Expected 'json' or 'json_object'.`,
        );
      }
    }
    return params;
  }

  private buildPayload(
    messages: ChatMessage[],
    options: ChatCompleteOptions,
    stream: boolean,
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      messages: toWireMessages(messages),
      stream,
      ...this.buildApiParams(options),
    };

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
    const response = await this.request(this.buildUrl('chat/completions'), {
      method: 'POST',
      headers: this.getHeaders(),
      json: this.buildPayload(messages, options, false),
      signal: options.signal,
    });
    await this.raiseForStatus(response, 'Azure OpenAI');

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
    const response = await this.request(this.buildUrl('chat/completions'), {
      method: 'POST',
      headers: this.getHeaders(),
      json: this.buildPayload(messages, options, true),
      signal: options.signal,
    });
    await this.raiseForStatus(response, 'Azure OpenAI');

    for await (const chunk of sseJsonEvents(response)) {
      // Azure can emit metadata-only chunks (e.g. content-filter results)
      // with an empty `choices` list. Skip them so every yielded chunk has
      // at least one choice, matching OpenAI.
      const choices = chunk.choices;
      if (!Array.isArray(choices) || choices.length === 0) continue;
      yield normalizeChunk(chunk);
    }
  }
}
