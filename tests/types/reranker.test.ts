import { describe, expect, test } from 'bun:test';

import { RerankResponse } from '../../src/types/reranker.js';

describe('RerankResponse', () => {
  const response = new RerankResponse({
    model: 'rerank-v3',
    results: [
      { index: 2, document: 'most relevant', relevanceScore: 0.99 },
      { index: 0, document: 'somewhat relevant', relevanceScore: 0.5 },
      { index: 1, document: 'least relevant', relevanceScore: 0.1 },
    ],
  });

  test('topResult returns highest ranked', () => {
    expect(response.topResult?.document).toBe('most relevant');
  });

  test('getTopK slices results', () => {
    expect(response.getTopK(2)).toHaveLength(2);
    expect(response.getTopK(10)).toHaveLength(3);
  });

  test('empty results yield null topResult', () => {
    const empty = new RerankResponse({ model: 'm', results: [] });
    expect(empty.topResult).toBeNull();
    expect(empty.usage).toBeNull();
  });
});
