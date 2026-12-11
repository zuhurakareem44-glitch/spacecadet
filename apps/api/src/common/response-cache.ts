/**
 * Tiny in-process TTL cache for hot public reads (search pages,
 * suggestions). Single-process by design — swap for Redis before running
 * multiple API replicas; the get/set interface stays the same.
 */
export class ResponseCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();
  private lastSweep = 0;

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 500,
  ) {}

  get(key: string): T | undefined {
    const hit = this.store.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: T): void {
    this.sweep();
    if (this.store.size >= this.maxEntries) {
      // Evict the oldest insertion (Map preserves order).
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  clear(): void {
    this.store.clear();
  }

  private sweep(): void {
    const now = Date.now();
    if (now - this.lastSweep < 30_000) return;
    this.lastSweep = now;
    for (const [key, hit] of [...this.store.entries()]) {
      if (hit.expiresAt <= now) this.store.delete(key);
    }
  }
}
