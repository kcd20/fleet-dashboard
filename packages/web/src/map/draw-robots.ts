import type { RobotStatus } from "@fleet/shared";
import { MAP_COLORS, STALE_COLOR, STATUS_COLORS } from "./colors";
import type { DrawnRobot } from "./motion";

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
 * heading. Robots are drawn one colour at a time so each colour is a single
 * path and a single fill() call: at 1,000 robots, changing fillStyle per
 * robot would cost far more than the extra passes over the list.
 *
 * Stale robots (nothing heard for 3 s) are drawn as hollow grey rings with
 * no heading line, whatever their last status was: their data can't be
 * trusted, and a ring reads as "no signal" rather than "idle".
 */
export function drawRobots(ctx: CanvasRenderingContext2D, robots: DrawnRobot[], px: number) {
  const r = robotRadius(px);

  for (const status of STATUSES) {
    ctx.beginPath();
    if (addCircles(ctx, robots, r, (robot) => !robot.stale && robot.status === status)) {
      ctx.fillStyle = STATUS_COLORS[status];
      ctx.fill();
    }
  }
  ctx.beginPath();
  if (addCircles(ctx, robots, r * 0.85, (robot) => robot.stale)) {
    ctx.strokeStyle = STALE_COLOR;
    ctx.lineWidth = 2 * px;
    ctx.stroke();
  }

  // Heading lines: from the centre to just past the edge, all in one path.
  ctx.beginPath();
  for (const robot of robots) {
    if (robot.stale) continue;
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

/** Adds a circle to the current path for each matching robot. Returns false if none matched. */
function addCircles(
  ctx: CanvasRenderingContext2D,
  robots: DrawnRobot[],
  r: number,
  include: (robot: DrawnRobot) => boolean,
): boolean {
  let any = false;
  for (const robot of robots) {
    if (!include(robot)) continue;
    ctx.moveTo(robot.x + r, robot.y);
    ctx.arc(robot.x, robot.y, r, 0, Math.PI * 2);
    any = true;
  }
  return any;
}

/** A ring around the selected robot, drawn last so it sits on top of neighbours. */
export function drawSelection(ctx: CanvasRenderingContext2D, robot: DrawnRobot, px: number) {
  const r = robotRadius(px);
  ctx.beginPath();
  ctx.arc(robot.x, robot.y, r + 4 * px, 0, Math.PI * 2);
  ctx.strokeStyle = MAP_COLORS.selection;
  ctx.lineWidth = 2.5 * px;
  ctx.stroke();
}
