import type { RobotState, RobotStatus } from "@fleet/shared";
import { MAP_COLORS, STATUS_COLORS } from "./colors";

/** Robot body radius in metres (a typical warehouse robot is ~0.8 m across). */
export const ROBOT_RADIUS = 0.45;
/** …but never smaller than this many CSS pixels, so robots stay visible zoomed out. */
const MIN_RADIUS_PX = 3;

const STATUSES = Object.keys(STATUS_COLORS) as RobotStatus[];

/** On-screen robot radius in metres for the current zoom. */
export function robotRadius(px: number): number {
  return Math.max(ROBOT_RADIUS, MIN_RADIUS_PX * px);
}

/**
 * Draws every robot as a circle coloured by status, with a line showing its
 * heading. Robots are drawn one status at a time so each colour is a single
 * path and a single fill() call: at 1,000 robots, changing fillStyle per
 * robot would cost far more than the extra passes over the list.
 */
export function drawRobots(ctx: CanvasRenderingContext2D, robots: RobotState[], px: number) {
  const r = robotRadius(px);

  for (const status of STATUSES) {
    ctx.beginPath();
    let any = false;
    for (const robot of robots) {
      if (robot.status !== status) continue;
      ctx.moveTo(robot.x + r, robot.y);
      ctx.arc(robot.x, robot.y, r, 0, Math.PI * 2);
      any = true;
    }
    if (!any) continue;
    ctx.fillStyle = STATUS_COLORS[status];
    ctx.fill();
  }

  // Heading lines: from the centre to just past the edge, all in one path.
  ctx.beginPath();
  for (const robot of robots) {
    ctx.moveTo(robot.x, robot.y);
    ctx.lineTo(
      robot.x + Math.cos(robot.heading) * r * 1.6,
      robot.y + Math.sin(robot.heading) * r * 1.6,
    );
  }
  ctx.strokeStyle = MAP_COLORS.heading;
  ctx.lineWidth = 1.5 * px;
  ctx.lineCap = "round";
  ctx.stroke();
}
