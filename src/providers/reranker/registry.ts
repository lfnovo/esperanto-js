/** Registry of reranker providers.
 *
 * The Python `transformers` provider (local torch models) is intentionally
 * not ported — Esperanto TS is HTTP-only.
 */

import type { RerankerModel, RerankerModelConfig } from './base.js';
import { JinaRerankerModel } from './jina.js';
import { VoyageRerankerModel } from './voyage.js';
import { CohereRerankerModel } from './cohere.js';

export type RerankerModelConstructor = new (
  modelName?: string,
  config?: RerankerModelConfig,
) => RerankerModel;

export const rerankerProviders: Record<string, RerankerModelConstructor> = {
  jina: JinaRerankerModel,
  voyage: VoyageRerankerModel,
  cohere: CohereRerankerModel,
};
