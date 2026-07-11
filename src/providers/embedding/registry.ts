/** Registry of embedding providers.
 *
 * The Python `transformers` provider (local torch models) is intentionally
 * not ported — Esperanto TS is HTTP-only.
 */

import type { EmbeddingModel, EmbeddingModelConfig } from './base.js';
import { OpenAIEmbeddingModel } from './openai.js';
import { OpenAICompatibleEmbeddingModel } from './openai-compatible.js';
import { GoogleEmbeddingModel } from './google.js';
import { OllamaEmbeddingModel } from './ollama.js';
import { VertexEmbeddingModel } from './vertex.js';
import { VoyageEmbeddingModel } from './voyage.js';
import { MistralEmbeddingModel } from './mistral.js';
import { AzureEmbeddingModel } from './azure.js';
import { JinaEmbeddingModel } from './jina.js';
import { OpenRouterEmbeddingModel } from './openrouter.js';
import { CohereEmbeddingModel } from './cohere.js';

export type EmbeddingModelConstructor = new (
  modelName?: string,
  config?: EmbeddingModelConfig,
) => EmbeddingModel;

export const embeddingProviders: Record<string, EmbeddingModelConstructor> = {
  openai: OpenAIEmbeddingModel,
  'openai-compatible': OpenAICompatibleEmbeddingModel,
  google: GoogleEmbeddingModel,
  ollama: OllamaEmbeddingModel,
  vertex: VertexEmbeddingModel,
  voyage: VoyageEmbeddingModel,
  mistral: MistralEmbeddingModel,
  azure: AzureEmbeddingModel,
  jina: JinaEmbeddingModel,
  openrouter: OpenRouterEmbeddingModel,
  cohere: CohereEmbeddingModel,
};
