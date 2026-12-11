/**
 * A sliding-window counter held in module memory.
 *
 * Best-effort by construction: on Vercel each warm function instance has its
 * own copy, a cold start begins empty, and nothing is shared between regions.
 * It slows a single noisy client hitting one warm instance; it does not stop a
 * distributed flood. Resend's own daily quota is the hard ceiling behind it.
 */
export type RateLimiter = {
  /** Records an attempt for `key` and says whether it is within the limit. */
  take(key: string, now: number): boolean;
};

export function createRateLimiter({
  limit,
  windowMs,
}: {
  limit: number;
  windowMs: number;
}): RateLimiter {
  const hits = new Map<string, number[]>();

  return {
    take(key, now) {
      const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);
      /* Drop keys that have gone quiet, so the map cannot grow without bound
         across a long-lived instance. Only when it is large: a sweep on every
         call would cost more than the entries it frees. */
      if (hits.size > 1000) {
        for (const [other, times] of hits) {
          if (times.every((at) => now - at >= windowMs)) hits.delete(other);
        }
      }
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      return true;
    },
  };
}
