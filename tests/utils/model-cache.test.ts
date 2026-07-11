import { describe, expect, test } from 'bun:test';

import { ModelCache } from '../../src/utils/model-cache.js';
import type { Model } from '../../src/types/model.js';

const models: Model[] = [{ id: 'gpt-4o', ownedBy: 'openai', type: 'language' }];

describe('ModelCache', () => {
  test('stores and retrieves entries', () => {
    const cache = new ModelCache();
    cache.set('openai:all', models);
    expect(cache.get('openai:all')).toEqual(models);
  });

  test('returns null for missing keys', () => {
    const cache = new ModelCache();
    expect(cache.get('missing')).toBeNull();
  });

  test('expires entries after TTL', async () => {
    const cache = new ModelCache();
    cache.set('k', models, 0.01);
    await new Promise((r) => setTimeout(r, 25));
    expect(cache.get('k')).toBeNull();
  });

  test('invalidate removes a single entry', () => {
    const cache = new ModelCache();
    cache.set('a', models);
    cache.set('b', models);
    cache.invalidate('a');
    expect(cache.get('a')).toBeNull();
    expect(cache.get('b')).toEqual(models);
  });

  test('clear removes everything', () => {
    const cache = new ModelCache();
    cache.set('a', models);
    cache.clear();
    expect(cache.get('a')).toBeNull();
  });
});
