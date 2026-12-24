import type { Point } from "./camera";
import type { DrawnRobot } from "./motion";

/**
 * The robot closest to `point` (world metres) within `radius`, or null.
 * Closest rather than first, so clicking between two touching robots picks
 * the one you aimed at. A linear scan: 1,000 distance checks per pointer
 * move or frame is negligible next to drawing.
 */
export function hitTest(robots: DrawnRobot[], point: Point, radius: number): DrawnRobot | null {
  let best: DrawnRobot | null = null;
  let bestDist = radius;
  for (const robot of robots) {
    const d = Math.hypot(robot.x - point.x, robot.y - point.y);
    if (d <= bestDist) {
      bestDist = d;
      best = robot;
    }
  }
  return best;
}
