export const BACKOFF = { baseMs: 500, maxMs: 15_000 } as const;

/**
 * Delay before reconnect attempt number `attempt` (0-based): 0.5 s, 1 s,
 * 2 s … capped at 15 s. Half of it is random ("equal jitter") so that when
 * the server restarts, every open dashboard doesn't reconnect at the same
 * instant.
 */
export function backoffDelay(attempt: number, rng: () => number = Math.random): number {
  const capped = Math.min(BACKOFF.maxMs, BACKOFF.baseMs * 2 ** attempt);
  return capped / 2 + (rng() * capped) / 2;
}
