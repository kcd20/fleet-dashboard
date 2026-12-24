import type { RobotState } from "@fleet/shared";

/** SPEC: a robot is stale if nothing has been heard from it for over 3 s. */
export const STALE_AFTER_MS = 3000;

/**
 * Milliseconds since the robot last reported. `lastSeen` is in server time,
 * so convert the browser's clock using the measured offset first.
 */
export function msSinceSeen(robot: RobotState, clockOffset: number, now: number): number {
  return Math.max(0, now - clockOffset - robot.lastSeen);
}

export function isStale(robot: RobotState, clockOffset: number, now: number): boolean {
  return msSinceSeen(robot, clockOffset, now) > STALE_AFTER_MS;
}
