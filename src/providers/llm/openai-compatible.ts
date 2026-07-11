/** OpenAI-compatible language model provider for custom endpoints.
 *
 * Also powers the profile system: config may include `profileName` (e.g.
 * "deepseek", "xai", "dashscope", "minimax") to resolve base URL, API key env
 * var, default model and feature flags from a declarative profile.
 */

import type { Model } from '../../types/model.js';
import type {
  ChatCompletion,
  ChatCompletionChunk,
  ChatMessage,
} from '../../types/response.js';
import type { ChatCompleteOptions } from './base.js';
import {
  normalizeChunk,
  normalizeCompletion,
} from './openai-common.js';
import { OpenAILanguageModel } from './openai.js';
import { getProfile, type OpenAICompatibleProfile } from './profiles.js';

/** Error text indicating the endpoint doesn't support json_object response format. */
const RESPONSE_FORMAT_ERROR = "'response_format.type' must be 'json_schema'";

/**
 * Extra-body keys that are silently stripped before merging into the payload
 * because they collide with first-class Esperanto behavior.
 */
const RESERVED_EXTRA_BODY_KEYS = new Set([
  'stream',
  'tools',
  'tool_choice',
  'parallel_tool_calls',
]);

/** Per-call options for OpenAI-compatible endpoints. */
export interface OpenAICompatibleChatOptions extends ChatCompleteOptions {
  /**
   * Additional top-level keys to merge into the request payload. Per-call
   * extras shallow-merge over instance-level extras from
   * `config.extraBody`; per-call wins on key collision. Reserved keys
   * (stream + tool-related) are stripped.
   */
  extraBody?: Record<string, unknown>;
}

/** OpenAI-compatible language model implementation for custom endpoints. */
export class OpenAICompatibleLanguageModel extends OpenAILanguageModel {
  // Assigned in resolveAccess(), which runs during the parent constructor.
  // `declare` avoids field initializers that would clobber those values.
  protected declare profile: OpenAICompatibleProfile | null;
  protected declare responseFormatUnsupported: boolean;
  protected declare instanceExtraBody: Record<string, unknown>;

  protected override resolveAccess(): void {
    this.profile = null;
    this.responseFormatUnsupported = false;

    const profileName = this.config.profileName;
    if (typeof profileName === 'string' && profileName) {
      const profile = getProfile(profileName);
      if (!profile) {
        throw new Error(`Unknown provider profile: '${profileName}'`);
      }
      this.profile = profile;

      // Profile-aware precedence: explicit config > profile env var > profile default
      this.baseUrl =
        this.baseUrl ??
        (profile.baseUrlEnv ? process.env[profile.baseUrlEnv] : undefined) ??
        profile.baseUrl;
      this.apiKey = this.apiKey ?? process.env[profile.apiKeyEnv];

      const display =
        profile.displayName ?? profile.name.charAt(0).toUpperCase() + profile.name.slice(1);
      if (!this.baseUrl) {
        throw new Error(
          `${display} base URL is not configured. ` +
            'Provide baseUrl in config or check the profile configuration.',
        );
      }
      if (!this.apiKey) {
        throw new Error(
          `${display} API key not found. ` +
            `Set ${profile.apiKeyEnv} environment variable or provide apiKey in config.`,
        );
      }
      if (profile.supportsResponseFormat === false) {
        this.responseFormatUnsupported = true;
      }
    } else {
      // Standard OpenAI-compatible configuration precedence
      this.baseUrl =
        this.baseUrl ??
        process.env.OPENAI_COMPATIBLE_BASE_URL_LLM ??
        process.env.OPENAI_COMPATIBLE_BASE_URL;
      if (!this.baseUrl) {
        throw new Error(
          'OpenAI-compatible base URL is required. ' +
            'Set OPENAI_COMPATIBLE_BASE_URL_LLM or OPENAI_COMPATIBLE_BASE_URL ' +
            'environment variable or provide baseUrl in config.',
        );
      }
      // Some endpoints don't require authentication
      this.apiKey =
        this.apiKey ??
        process.env.OPENAI_COMPATIBLE_API_KEY_LLM ??
        process.env.OPENAI_COMPATIBLE_API_KEY ??
        'not-required';
    }

    this.baseUrl = this.normalizeBaseUrl(this.baseUrl);
    const extraBody = this.config.extraBody;
    this.instanceExtraBody =
      extraBody && typeof extraBody === 'object'
        ? (extraBody as Record<string, unknown>)
        : {};
  }

  override get provider(): string {
    return this.profile?.name ?? 'openai-compatible';
  }

  protected override getDefaultModel(): string {
    return this.profile?.defaultModel ?? 'gpt-3.5-turbo';
  }

  protected override errorLabel(): string {
    return 'OpenAI-compatible endpoint';
  }

  /**
   * Check if this endpoint is likely LM Studio based on port 1234 (its
   * default). Heuristic to avoid sending the unsupported response_format
   * parameter.
   */
  protected isLikelyLmStudio(): boolean {
    if (!this.baseUrl) return false;
    return this.baseUrl.includes(':1234/') || this.baseUrl.replace(/\/+$/, '').endsWith(':1234');
  }

  protected isResponseFormatError(error: unknown): boolean {
    return String(error).includes(RESPONSE_FORMAT_ERROR);
  }

  protected override applyStructured(params: Record<string, unknown>): void {
    super.applyStructured(params);
    if (
      'response_format' in params &&
      (this.isLikelyLmStudio() || this.responseFormatUnsupported)
    ) {
      delete params.response_format;
    }
  }

  protected override buildPayload(
    messages: ChatMessage[],
    options: OpenAICompatibleChatOptions,
    stream: boolean,
  ): Record<string, unknown> {
    const payload = super.buildPayload(messages, options, stream);
    // Per-call extras shallow-merge over instance-level extras; per-call wins
    // on collision. Reserved keys (stream + tool-related) are stripped first.
    const merged = { ...this.instanceExtraBody, ...(options.extraBody ?? {}) };
    for (const [key, value] of Object.entries(merged)) {
      if (RESERVED_EXTRA_BODY_KEYS.has(key)) continue;
      payload[key] = value;
    }
    return payload;
  }

  protected override normalize(data: Record<string, unknown>): ChatCompletion {
    return normalizeCompletion(data, this.provider, {
      lenient: true,
      fallbackModel: this.getModelName(),
    });
  }

  protected override normalizeStreamChunk(
    data: Record<string, unknown>,
  ): ChatCompletionChunk {
    return normalizeChunk(data, { lenient: true, fallbackModel: this.getModelName() });
  }

  override async chatComplete(
    messages: ChatMessage[],
    options: OpenAICompatibleChatOptions = {},
  ): Promise<ChatCompletion> {
    try {
      return await super.chatComplete(messages, options);
    } catch (error) {
      if (this.isResponseFormatError(error) && !this.responseFormatUnsupported) {
        // Endpoint doesn't support json_object response_format; retry without it.
        this.responseFormatUnsupported = true;
        return await super.chatComplete(messages, options);
      }
      throw error;
    }
  }

  override async *chatCompleteStream(
    messages: ChatMessage[],
    options: OpenAICompatibleChatOptions = {},
  ): AsyncGenerator<ChatCompletionChunk> {
    try {
      yield* super.chatCompleteStream(messages, options);
    } catch (error) {
      if (this.isResponseFormatError(error) && !this.responseFormatUnsupported) {
        this.responseFormatUnsupported = true;
        yield* super.chatCompleteStream(messages, options);
        return;
      }
      throw error;
    }
  }

  override async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/models`, {
        headers: this.getHeaders(),
      });
      await this.raiseForStatus(response, this.errorLabel());

      const data = (await response.json()) as { data?: Record<string, unknown>[] };
      const profileOwnedBy = this.profile?.ownedBy;
      let models: Model[] = (data.data ?? [])
        .filter((model) => typeof model.id === 'string')
        .map((model) => ({
          id: model.id as string,
          ownedBy:
            profileOwnedBy ??
            (typeof model.owned_by === 'string' ? model.owned_by : 'custom'),
          contextWindow:
            typeof model.context_window === 'number' ? model.context_window : null,
        }));

      const prefix = this.profile?.modelPrefixFilter;
      if (prefix) {
        models = models.filter((model) => model.id.startsWith(prefix));
      }
      return models;
    } catch {
      // Endpoint may not support model listing; don't fail completely.
      return [];
    }
  }
}
