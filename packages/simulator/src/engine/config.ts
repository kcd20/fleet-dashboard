// Tuning knobs for the simulation. Rates are tuned for a watchable demo
// (a robot needs charging every few minutes), not for realism.
export const SIM = {
  /** m/s; each robot gets a top speed somewhere in this range. */
  speedRange: [1.2, 1.8],
  /** Battery % per second. */
  drainMoving: 0.25,
  drainIdle: 0.01,
  chargeRate: 5,
  /** Fleet robots per charging slot; see slotsPerDock() in docks.ts. */
  robotsPerSlot: 7,
  /** Below this % a robot heads for the nearest free dock. */
  lowBattery: 15,
  /** How long a robot waits at a bay before taking its next task. */
  dwellMs: [2000, 4000],
  /** How long a robot holds position after a goto command. */
  gotoHoldMs: 10_000,
  /** Chance per robot per second of a fault (~1 a minute across 50 robots). */
  faultRate: 1 / 3000,
  /** Stuck / sensor faults clear on their own after this, if nobody intervenes. */
  faultDurationMs: [60_000, 120_000],
  offlineDurationMs: [15_000, 45_000],
  /** Chance that a command is rejected with "busy", to exercise the UI's failure path. */
  commandRejectChance: 0.05,
  /**
   * Each tick, 1/N of the robots send every field, not just changed ones, so
   * a client that missed a delta (CHAOS drops them) heals within N ticks
   * (5 s at 10 Hz). Costs about 3% extra bandwidth at 1,000 robots.
   */
  fullRefreshTicks: 50,
  /** Robots with no changes still send lastSeen this often, so clients can detect stale ones. */
  heartbeatMs: 1000,
  /** Cap on a single step, so a stalled event loop doesn't teleport robots. */
  maxStepMs: 1000,
} as const;
