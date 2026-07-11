/** Azure OpenAI embedding model provider. */

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import { extraApiConfig } from './shared.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';
import { validateAndDecodeEmbedding } from '../../utils/embedding.js';

/** Configuration for the Azure OpenAI embedding provider. */
export interface AzureEmbeddingModelConfig extends EmbeddingModelConfig {
  /** Azure OpenAI API version (e.g. "2023-05-15"). */
  apiVersion?: string;
  /** Azure OpenAI endpoint URL. Alternative to baseUrl. */
  azureEndpoint?: string;
}

export class AzureEmbeddingModel extends EmbeddingModel {
  readonly provider = 'azure';

  azureEndpoint: string;
  apiVersion: string;
  deploymentName: string;

  constructor(modelName?: string, config: AzureEmbeddingModelConfig = {}) {
    super(modelName, config);

    // Resolve configuration: config > modality env var > generic env var
    this.apiKey =
      this.apiKey ??
      process.env.AZURE_OPENAI_API_KEY_EMBEDDING ??
      process.env.AZURE_OPENAI_API_KEY;

    const azureEndpoint =
      config.azureEndpoint ??
      this.baseUrl ??
      process.env.AZURE_OPENAI_ENDPOINT_EMBEDDING ??
      process.env.AZURE_OPENAI_ENDPOINT;

    const apiVersion =
      config.apiVersion ??
      process.env.AZURE_OPENAI_API_VERSION_EMBEDDING ??
      process.env.OPENAI_API_VERSION ?? // Backward compatibility
      process.env.AZURE_OPENAI_API_VERSION;

    if (!this.apiKey) {
      throw new Error(
        'Azure OpenAI API key not found. Set AZURE_OPENAI_API_KEY_EMBEDDING ' +
          'or AZURE_OPENAI_API_KEY environment variable, or provide in config.',
      );
    }
    if (!azureEndpoint) {
      throw new Error(
        'Azure OpenAI endpoint not found. Set AZURE_OPENAI_ENDPOINT_EMBEDDING ' +
          'or AZURE_OPENAI_ENDPOINT environment variable, or provide in config.',
      );
    }
    if (!apiVersion) {
      throw new Error(
        'Azure OpenAI API version not found. Set AZURE_OPENAI_API_VERSION_EMBEDDING ' +
          'or AZURE_OPENAI_API_VERSION environment variable, or provide in config.',
      );
    }

    this.azureEndpoint = this.normalizeBaseUrl(azureEndpoint) as string;
    this.apiVersion = apiVersion;
    // The deployment name is the model name for Azure.
    this.deploymentName = this.modelName ?? this.getDefaultModel();
  }

  protected getDefaultModel(): string {
    return 'text-embedding-3-small';
  }

  private getHeaders(): Record<string, string> {
    return {
      'api-key': this.apiKey ?? '', // Azure uses api-key, not Bearer
      'Content-Type': 'application/json',
    };
  }

  /** Build the Azure OpenAI URL with the deployment name. */
  private buildUrl(): string {
    return `${this.azureEndpoint}/openai/deployments/${this.deploymentName}/embeddings?api-version=${this.apiVersion}`;
  }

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
      throw new Error(`Azure OpenAI API error: ${message}`);
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    const cleaned = texts.map((text) => this.cleanText(text));

    const payload = {
      input: cleaned,
      model: this.deploymentName,
      ...extraApiConfig(this.config, ['apiVersion', 'azureEndpoint']),
    };

    const response = await this.request(this.buildUrl(), {
      headers: this.getHeaders(),
      json: payload,
    });
    await this.handleError(response);

    const data = (await response.json()) as { data: Array<{ embedding?: unknown }> };
    return data.data.map((item, idx) => validateAndDecodeEmbedding(idx, item.embedding));
  }

  async listModels(): Promise<Model[]> {
    // Azure doesn't have a models API endpoint - it uses deployments.
    return [];
  }
}
