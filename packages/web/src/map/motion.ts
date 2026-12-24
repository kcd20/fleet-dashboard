import type { RobotState, RobotStatus } from "@fleet/shared";
import { isStale } from "../store/stale";

/** What the renderer draws for one robot this frame. */
export interface DrawnRobot {
  id: string;
  x: number;
  y: number;
  heading: number;
  status: RobotStatus;
  stale: boolean;
}

/**
 * Slightly longer than the server's 100 ms tick, so a robot is still gliding
 * when its next update lands instead of stopping and starting each tick.
 */
export const GLIDE_MS = 110;
/** Jumps further than this (e.g. a fresh snapshot after reconnecting) snap instead of sliding across the map. */
const SNAP_DISTANCE_M = 5;

interface Motion {
  /** The store object we last saw; a new object means the robot changed. */
  source: RobotState;
  from: { x: number; y: number; heading: number };
  to: { x: number; y: number; heading: number };
  start: number;
  drawn: DrawnRobot;
}

/**
 * Turns 10 Hz position updates into smooth 60 fps motion. Each time a robot's
 * position changes, it glides from where it is currently *drawn* to the new
 * position over GLIDE_MS. Drawn objects are reused between frames, so a
 * 1,000-robot fleet doesn't allocate 1,000 objects per frame.
 */
export class MotionTracker {
  private readonly motions = new Map<string, Motion>();
  private readonly frameList: DrawnRobot[] = [];

  /**
   * @param animNow performance.now(), for animation timing
   * @param wallNow Date.now(), for comparing with server timestamps (staleness)
   */
  update(
    robots: Map<string, RobotState>,
    clockOffset: number,
    animNow: number,
    wallNow: number,
  ): DrawnRobot[] {
    const list = this.frameList;
    list.length = 0;

    for (const robot of robots.values()) {
      let motion = this.motions.get(robot.id);
      if (!motion) {
        motion = createMotion(robot, animNow);
        this.motions.set(robot.id, motion);
      } else if (motion.source !== robot) {
        retarget(motion, robot, animNow);
      }

      const t = Math.min(1, (animNow - motion.start) / GLIDE_MS);
      const d = motion.drawn;
      d.x = lerp(motion.from.x, motion.to.x, t);
      d.y = lerp(motion.from.y, motion.to.y, t);
      d.heading = lerpAngle(motion.from.heading, motion.to.heading, t);
      d.status = robot.status;
      d.stale = isStale(robot, clockOffset, wallNow);
      list.push(d);
    }

    // Forget robots that are gone (e.g. after a reset to fewer robots).
    if (this.motions.size > robots.size) {
      for (const id of this.motions.keys()) if (!robots.has(id)) this.motions.delete(id);
    }
    return list;
  }
}

function createMotion(robot: RobotState, now: number): Motion {
  const pose = { x: robot.x, y: robot.y, heading: robot.heading };
  return {
    source: robot,
    from: { ...pose },
    to: { ...pose },
    start: now - GLIDE_MS, // already "arrived": first appearance doesn't animate
    drawn: { id: robot.id, ...pose, status: robot.status, stale: false },
  };
}

function retarget(motion: Motion, robot: RobotState, now: number): void {
  motion.source = robot;
  const { drawn, to } = motion;
  if (robot.x === to.x && robot.y === to.y && robot.heading === to.heading) return; // e.g. only battery changed
  const jump = Math.hypot(robot.x - drawn.x, robot.y - drawn.y);
  if (jump > SNAP_DISTANCE_M) {
    motion.from = { x: robot.x, y: robot.y, heading: robot.heading };
  } else {
    motion.from = { x: drawn.x, y: drawn.y, heading: drawn.heading };
  }
  motion.to = { x: robot.x, y: robot.y, heading: robot.heading };
  motion.start = now;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Interpolates the short way round, so 350° → 10° turns 20°, not 340°. */
export function lerpAngle(a: number, b: number, t: number): number {
  let diff = (b - a) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
