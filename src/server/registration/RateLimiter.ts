interface RateWindowEntry {
  readonly timestamps: number[];
}

export interface RateLimitResult {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

export class RateLimiter {
  private readonly store = new Map<string, RateWindowEntry>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxEntries: number;

  public constructor(options?: {
    readonly maxRequests?: number;
    readonly windowMs?: number;
    readonly maxEntries?: number;
  }) {
    this.maxRequests = options?.maxRequests ?? 8;
    this.windowMs = options?.windowMs ?? 10 * 60 * 1000;
    this.maxEntries = options?.maxEntries ?? 4000;
  }

  public checkAndRecord(key: string, nowMs = Date.now()): RateLimitResult {
    const cutoff = nowMs - this.windowMs;
    const existing = this.store.get(key);
    const activeTimestamps = existing
      ? existing.timestamps.filter((ts) => ts > cutoff)
      : [];

    if (activeTimestamps.length >= this.maxRequests) {
      const oldestActive = activeTimestamps[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldestActive + this.windowMs - nowMs);
      this.store.set(key, { timestamps: activeTimestamps });
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    activeTimestamps.push(nowMs);
    this.store.set(key, { timestamps: activeTimestamps });

    if (this.store.size > this.maxEntries) {
      this.prune(cutoff);
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  private prune(cutoff: number): void {
    for (const [key, entry] of this.store) {
      const active = entry.timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.store.delete(key);
      } else {
        this.store.set(key, { timestamps: active });
      }
      if (this.store.size <= Math.floor(this.maxEntries * 0.75)) {
        break;
      }
    }
  }
}

