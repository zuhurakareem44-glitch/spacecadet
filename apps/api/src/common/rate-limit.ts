/**
 * In-process sliding-window rate limiter (no external dependency).
 *
 * Per-process state is right-sized for a single-instance deployment;
 * before running multiple API replicas, swap the store for Redis while
 * keeping the same `allow(key)` contract. Keys are built by callers
 * (IP or user id + route bucket) so auth attempts, search and creates
 * can be throttled independently.
 */
import { Injectable } from '@nestjs/common';

interface Bucket {
  hits: number[];
}

@Injectable()
export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private lastSweep = 0;

  /**
   * Returns true when the hit is allowed. `limit` hits are permitted per
   * `windowMs`; excess hits are rejected. Expired buckets are swept lazily
   * so memory stays bounded without a timer.
   */
  allow(key: string, limit: number, windowMs: number): boolean {
    const now = Date.now();
    this.sweep(now);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { hits: [] };
      this.buckets.set(key, bucket);
    }
    const cutoff = now - windowMs;
    bucket.hits = bucket.hits.filter((t) => t > cutoff);
    if (bucket.hits.length >= limit) return false;
    bucket.hits.push(now);
    return true;
  }

  private sweep(now: number): void {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [key, bucket] of [...this.buckets.entries()]) {
      const recent = bucket.hits.filter((t) => t > now - 300_000);
      if (recent.length === 0) this.buckets.delete(key);
      else bucket.hits = recent;
    }
  }
}
