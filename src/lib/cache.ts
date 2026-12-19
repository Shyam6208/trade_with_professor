interface CacheEntry<T> {
  value: T;
  softExpiresAt: number;
  hardExpiresAt: number;
  fetchedAt: number;
}

export interface CacheResult<T> {
  value: T;
  isStale: boolean;
  isRevalidating: boolean;
  fetchedAt: number;
  ageMs: number;
}

class MemorySWRCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();

  private startFetch<T>(
    key: string,
    softTtlSeconds: number,
    hardTtlSeconds: number,
    fetcher: () => Promise<T>
  ): Promise<T> {
    const active = this.inflight.get(key) as Promise<T> | undefined;
    if (active) return active;

    const p = (async () => {
      try {
        const val = await fetcher();
        const now = Date.now();
        this.store.set(key, {
          value: val,
          softExpiresAt: now + softTtlSeconds * 1000,
          hardExpiresAt: now + Math.max(hardTtlSeconds, softTtlSeconds) * 1000,
          fetchedAt: now,
        });
        return val;
      } finally {
        this.inflight.delete(key);
      }
    })();

    this.inflight.set(key, p);
    return p;
  }

  /**
   * True Stale-While-Revalidate cache:
   * - Before softExpiresAt: returns cached value immediately (isStale=false)
   * - Between softExpiresAt and hardExpiresAt: returns cached value in <1ms AND refreshes silently in background!
   * - After hardExpiresAt (or when forceFresh=true): awaits fresh fetch (falling back to stale on error).
   */
  async getOrFetch<T>(
    key: string,
    softTtlSeconds: number,
    fetcher: () => Promise<T>,
    options?: {
      hardTtlSeconds?: number;
      forceFresh?: boolean;
      allowStaleOnError?: boolean;
    }
  ): Promise<CacheResult<T>> {
    const hardTtl = options?.hardTtlSeconds ?? Math.max(softTtlSeconds * 6, 90);
    const forceFresh = options?.forceFresh ?? false;
    const allowStale = options?.allowStaleOnError ?? true;
    const now = Date.now();
    const existing = this.store.get(key) as CacheEntry<T> | undefined;

    if (!forceFresh && existing) {
      if (now < existing.softExpiresAt) {
        return {
          value: existing.value,
          isStale: false,
          isRevalidating: false,
          fetchedAt: existing.fetchedAt,
          ageMs: now - existing.fetchedAt,
        };
      }
      if (now < existing.hardExpiresAt) {
        // Return instantly in <1ms while refreshing in background
        void this.startFetch(key, softTtlSeconds, hardTtl, fetcher).catch(() => {});
        return {
          value: existing.value,
          isStale: true,
          isRevalidating: true,
          fetchedAt: existing.fetchedAt,
          ageMs: now - existing.fetchedAt,
        };
      }
    }

    try {
      const val = await this.startFetch(key, softTtlSeconds, hardTtl, fetcher);
      const fresh = this.store.get(key) as CacheEntry<T> | undefined;
      const fetchedAt = fresh?.fetchedAt ?? Date.now();
      return {
        value: val,
        isStale: false,
        isRevalidating: false,
        fetchedAt,
        ageMs: Date.now() - fetchedAt,
      };
    } catch (err) {
      if (allowStale && existing) {
        return {
          value: existing.value,
          isStale: true,
          isRevalidating: false,
          fetchedAt: existing.fetchedAt,
          ageMs: Date.now() - existing.fetchedAt,
        };
      }
      throw err;
    }
  }

  clear(prefix?: string): void {
    if (!prefix) {
      this.store.clear();
      return;
    }
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) this.store.delete(k);
    }
  }
}

const g = globalThis as unknown as { __arthaCacheV2?: MemorySWRCache };
if (!g.__arthaCacheV2) {
  g.__arthaCacheV2 = new MemorySWRCache();
}
export const marketCache = g.__arthaCacheV2;
