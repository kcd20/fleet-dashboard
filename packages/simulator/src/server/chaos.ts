// CHAOS=true makes the network misbehave on purpose, so the front end's
// resilience (reconnects, stale robots, command timeouts) can be seen working.

export const CHAOS_RATES = {
  /** Per client, per tick. Deltas carry absolute values, so a lost one only
   * leaves fields stale until they change again or the engine's rolling full
   * refresh resends them (within 5 s; see SIM.fullRefreshTicks). */
  dropDelta: 0.05,
  /** Per client, per second: about one forced disconnect a minute. */
  disconnectPerSec: 1 / 60,
  /** Ack never arrives; the client's 5 s command timeout should fire. */
  dropAck: 0.1,
  /** Ack arrives late: sometimes past the 5 s timeout. */
  delayAck: 0.2,
  ackExtraDelayMs: [1000, 6000],
} as const;

export interface Chaos {
  dropDelta(): boolean;
  disconnect(tickMs: number): boolean;
  /** null = drop the ack; otherwise extra delay in ms before sending it. */
  ackDelay(): number | null;
}

export function createChaos(rng: () => number = Math.random): Chaos {
  const [minExtra, maxExtra] = CHAOS_RATES.ackExtraDelayMs;
  return {
    dropDelta: () => rng() < CHAOS_RATES.dropDelta,
    disconnect: (tickMs) => rng() < CHAOS_RATES.disconnectPerSec * (tickMs / 1000),
    ackDelay: () => {
      if (rng() < CHAOS_RATES.dropAck) return null;
      if (rng() < CHAOS_RATES.delayAck) return minExtra + rng() * (maxExtra - minExtra);
      return 0;
    },
  };
}
