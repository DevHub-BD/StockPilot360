export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface RateLimitBucket {
  resetAt: number;
  count: number;
}

export function createFixedWindowRateLimiter(
  limit: number,
  windowMs: number,
  now: () => number = Date.now,
) {
  const buckets = new Map<string, RateLimitBucket>();
  let requestsSinceCleanup = 0;

  return (key: string): RateLimitDecision => {
    const currentTime = now();
    let bucket = buckets.get(key);

    if (!bucket || currentTime >= bucket.resetAt) {
      bucket = { resetAt: currentTime + windowMs, count: 0 };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    requestsSinceCleanup += 1;

    if (requestsSinceCleanup >= 256) {
      for (const [bucketKey, value] of buckets) {
        if (currentTime >= value.resetAt) buckets.delete(bucketKey);
      }
      requestsSinceCleanup = 0;
    }

    const allowed = bucket.count <= limit;
    return {
      allowed,
      remaining: Math.max(0, limit - bucket.count),
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((bucket.resetAt - currentTime) / 1000),
      ),
    };
  };
}
