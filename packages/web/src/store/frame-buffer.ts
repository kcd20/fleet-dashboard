import type { AlertMessage, RobotState } from "@fleet/shared";
import type { DeltaBatch } from "../fleet-source/types";
import { emptyBatch, MAX_ALERTS, mergeUpdate } from "./updates";
import type { PendingBatch } from "./updates";

export interface FrameScheduler {
  request(callback: () => void): number;
  cancel(handle: number): void;
}

const animationFrames: FrameScheduler = {
  request: (cb) => requestAnimationFrame(cb),
  cancel: (handle) => cancelAnimationFrame(handle),
};

export interface FrameBuffer {
  pushSnapshot(robots: RobotState[]): void;
  pushDelta(delta: DeltaBatch, receivedAt?: number): void;
  pushAlert(alert: AlertMessage): void;
  dispose(): void;
}

/**
 * Collects incoming messages and hands them over at most once per animation
 * frame (architecture rule 1). Messages arrive at irregular times (deltas,
 * alerts, bursts after a network hiccup); this way the store changes at most
 * once per frame, never more often than the screen can show. Updates are
 * merged per robot, so a background tab (where rAF pauses) holds at most one
 * pending update per robot.
 */
export function createFrameBuffer(
  flush: (batch: PendingBatch) => void,
  scheduler: FrameScheduler = animationFrames,
): FrameBuffer {
  let batch = emptyBatch();
  let handle: number | null = null;

  const schedule = () => {
    handle ??= scheduler.request(() => {
      handle = null;
      const ready = batch;
      batch = emptyBatch();
      flush(ready);
    });
  };

  return {
    pushSnapshot(robots) {
      // Anything queued before a snapshot is already reflected in it.
      batch.snapshot = robots;
      batch.updates.clear();
      schedule();
    },
    pushDelta(delta, receivedAt = Date.now()) {
      for (const update of delta.updates) mergeUpdate(batch.updates, update);
      batch.clockOffset = receivedAt - delta.t;
      schedule();
    },
    pushAlert(alert) {
      batch.alerts.push(alert);
      if (batch.alerts.length > MAX_ALERTS) batch.alerts.shift();
      schedule();
    },
    dispose() {
      if (handle !== null) scheduler.cancel(handle);
      handle = null;
      batch = emptyBatch();
    },
  };
}
