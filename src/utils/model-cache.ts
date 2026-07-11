/** Model list cache with TTL expiration. */

import type { Model } from '../types/model.js';

interface CachedResult {
  data: Model[];
  expiresAt: number;
}

/**
 * Cache for model lists with time-based expiration. Used to reduce
 * unnecessary API calls to provider model listing endpoints.
 */
export class ModelCache {
  private cache = new Map<string, CachedResult>();

  /** Get cached models, or null when absent or expired. */
  get(cacheKey: string): Model[] | null {
    const cached = this.cache.get(cacheKey);
    if (!cached) return null;
    if (Date.now() > cached.expiresAt) {
      this.cache.delete(cacheKey);
      return null;
    }
    return cached.data;
  }

  /** Store models in the cache. `ttl` is in seconds (default 1 hour). */
  set(cacheKey: string, data: Model[], ttl = 3600): void {
    this.cache.set(cacheKey, { data, expiresAt: Date.now() + ttl * 1000 });
  }

  /** Clear all cached entries. */
  clear(): void {
    this.cache.clear();
  }

  /** Invalidate a specific cache entry. */
  invalidate(cacheKey: string): void {
    this.cache.delete(cacheKey);
  }
}
