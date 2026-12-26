import type { RobotState } from "@fleet/shared";
import { isStale } from "./stale";

/** SPEC: detail charts cover the last 60 s. */
export const HISTORY_WINDOW_MS = 60_000;
/** 4 Hz, the same rate as the rest of the UI; smooth enough for a 60 s chart. */
export const HISTORY_SAMPLE_MS = 250;

/** Chart-ready data, oldest first. x is seconds relative to now (-60 … 0); gaps are null. */
export interface RobotSeries {
  x: number[];
  battery: (number | null)[];
  speed: (number | null)[];
}

export interface FleetHistory {
  /** Records one sample of every robot; robots that are gone are dropped. */
  record(now: number, robots: ReadonlyMap<string, RobotState>, clockOffset: number): void;
  /** The robot's recent samples, or null if it has never been recorded. */
  series(id: string, now: number): RobotSeries | null;
  /** Called after every record(). Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  clear(): void;
}

interface Buffers {
  battery: Float32Array;
  speed: Float32Array;
}

/**
 * Ring buffers of battery and speed for every robot, sampled together so all
 * robots share one time axis. Every robot is recorded (not just the selected
 * one) so selecting a robot shows its last minute straight away. At 1,000
 * robots that is about 2 MB of typed arrays and no per-sample allocation.
 *
 * Missing values are NaN in the buffers and null in the output, which uPlot
 * draws as a gap. A stale robot records a gap rather than its frozen values.
 */
export function createFleetHistory(capacity = HISTORY_WINDOW_MS / HISTORY_SAMPLE_MS): FleetHistory {
  const times = new Float64Array(capacity);
  const byRobot = new Map<string, Buffers>();
  const listeners = new Set<() => void>();
  let head = 0; // next slot to write
  let count = 0;

  const newBuffers = (): Buffers => ({
    battery: new Float32Array(capacity).fill(NaN),
    speed: new Float32Array(capacity).fill(NaN),
  });

  return {
    record(now, robots, clockOffset) {
      times[head] = now;
      for (const id of byRobot.keys()) if (!robots.has(id)) byRobot.delete(id);
      for (const robot of robots.values()) {
        let buffers = byRobot.get(robot.id);
        if (!buffers) {
          buffers = newBuffers();
          byRobot.set(robot.id, buffers);
        }
        const stale = isStale(robot, clockOffset, now);
        buffers.battery[head] = stale ? NaN : robot.battery;
        buffers.speed[head] = stale ? NaN : robot.speed;
      }
      head = (head + 1) % capacity;
      count = Math.min(count + 1, capacity);
      for (const listener of listeners) listener();
    },

    series(id, now) {
      const buffers = byRobot.get(id);
      if (!buffers) return null;
      const out: RobotSeries = { x: [], battery: [], speed: [] };
      const start = (head - count + capacity) % capacity;
      for (let i = 0; i < count; i++) {
        const slot = (start + i) % capacity;
        // Always in range; the fallbacks only satisfy noUncheckedIndexedAccess.
        const battery = buffers.battery[slot] ?? NaN;
        const speed = buffers.speed[slot] ?? NaN;
        out.x.push(((times[slot] ?? now) - now) / 1000);
        out.battery.push(Number.isNaN(battery) ? null : battery);
        out.speed.push(Number.isNaN(speed) ? null : speed);
      }
      return out;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    clear() {
      byRobot.clear();
      head = 0;
      count = 0;
    },
  };
}

/** The app's history, shared by the sampler and the detail charts. */
export const fleetHistory = createFleetHistory();

/**
 * Samples the store into the history on a timer, independent of React.
 * Returns a cleanup function (safe to use as a useEffect cleanup).
 */
export function startHistorySampler(
  history: FleetHistory,
  getState: () => { robots: ReadonlyMap<string, RobotState>; clockOffset: number },
  intervalMs = HISTORY_SAMPLE_MS,
): () => void {
  const timer = setInterval(() => {
    const { robots, clockOffset } = getState();
    history.record(Date.now(), robots, clockOffset);
  }, intervalMs);
  return () => {
    clearInterval(timer);
    history.clear();
  };
}
