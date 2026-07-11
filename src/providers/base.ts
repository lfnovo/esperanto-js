/** Shared provider foundation: configuration, timeout/SSL resolution and HTTP. */

import {
  httpRequest,
  safeText,
  type HttpClientOptions,
  type RequestOptions,
} from '../utils/http.js';
import { getSslVerify } from '../utils/ssl.js';
import { getTimeout, type ProviderType } from '../utils/timeout.js';
import type { Model } from '../types/model.js';

/** Configuration options shared by every provider. */
export interface BaseProviderConfig {
  /** API key. Falls back to the provider's environment variable. */
  apiKey?: string;
  /** Base URL override for the API endpoint. */
  baseUrl?: string;
  /** HTTP timeout in seconds. */
  timeout?: number;
  /** Enable/disable SSL certificate verification. */
  verifySsl?: boolean;
  /** Path to a custom CA bundle file. */
  sslCaBundle?: string;
  /** Organization identifier (OpenAI-style providers). */
  organization?: string;
  /** Provider-specific extras. */
  [key: string]: unknown;
}

/**
 * Base class for all Esperanto providers.
 *
 * Follows the same three-tier configuration priority as the Python library:
 * config object > environment variables > provider defaults.
 */
export abstract class BaseProvider {
  apiKey?: string;
  baseUrl?: string;
  modelName?: string;
  organization?: string;

  /** Raw config values, used by timeout/SSL resolution and providers. */
  protected config: Record<string, unknown>;

  constructor(modelName?: string, config: BaseProviderConfig = {}) {
    this.config = { modelName, ...config };
    if (typeof config.apiKey === 'string') this.apiKey = config.apiKey;
    if (typeof config.baseUrl === 'string') this.baseUrl = config.baseUrl;
    if (typeof config.organization === 'string') this.organization = config.organization;
    if (modelName) this.modelName = modelName;
  }

  /** The provider name (e.g. "openai"). */
  abstract readonly provider: string;

  /** Provider type used for timeout defaults. */
  protected abstract getProviderType(): ProviderType;

  /** The default model name for this provider. */
  protected abstract getDefaultModel(): string;

  /** List available models for this provider. */
  abstract listModels(): Promise<Model[]>;

  /** The resolved model name (configured value or provider default). */
  getModelName(): string {
    const fromConfig = this.config.modelName;
    if (typeof fromConfig === 'string' && fromConfig) return fromConfig;
    return this.getDefaultModel();
  }

  /** Resolved HTTP options (timeout + SSL) for this provider instance. */
  protected httpOptions(): HttpClientOptions {
    return {
      timeout: getTimeout(this.config, this.getProviderType()),
      sslVerify: getSslVerify(this.config),
    };
  }

  /** Perform an HTTP request with this provider's timeout and SSL settings. */
  protected async request(url: string, options: RequestOptions = {}): Promise<Response> {
    return httpRequest(url, this.httpOptions(), options);
  }

  /**
   * Throw a normalized error when a response indicates failure. Providers can
   * override to parse provider-specific error payloads.
   */
  protected async raiseForStatus(response: Response, label?: string): Promise<void> {
    if (!response.ok) {
      const text = await safeText(response);
      throw new Error(
        `${label ?? this.provider} API error (${response.status}): ${text || response.statusText}`,
      );
    }
  }

  /** Strip trailing slashes to avoid double-slash in URL paths. */
  protected normalizeBaseUrl(url: string | undefined): string | undefined {
    return url?.replace(/\/+$/, '');
  }
}
