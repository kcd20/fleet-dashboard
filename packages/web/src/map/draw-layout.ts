import type { WarehouseLayout } from "@fleet/shared";
import { MAP_COLORS } from "./colors";

const LANE_WIDTH = 1.6; // m: drawn corridors, a bit wider than a robot
const BAY_SIZE = 0.9; // m
const DOCK_SIZE = { width: 1.8, height: 1.4 }; // m

/**
 * Draws the static floor plan. The context is already transformed to world
 * metres; `px` is the size of one CSS pixel in metres, for anything that
 * should stay the same size on screen at any zoom (outlines, text).
 */
export function drawLayout(ctx: CanvasRenderingContext2D, layout: WarehouseLayout, px: number) {
  ctx.fillStyle = MAP_COLORS.floor;
  ctx.fillRect(0, 0, layout.width, layout.height);

  const waypoints = new Map(layout.waypoints.map((w) => [w.id, w]));

  // Corridors: one path for every edge, stroked once.
  ctx.strokeStyle = MAP_COLORS.lane;
  ctx.lineWidth = LANE_WIDTH;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const [a, b] of layout.edges) {
    const from = waypoints.get(a);
    const to = waypoints.get(b);
    if (!from || !to) continue;
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
  }
  ctx.stroke();

  ctx.fillStyle = MAP_COLORS.shelving;
  for (const aisle of layout.aisles) ctx.fillRect(aisle.x, aisle.y, aisle.width, aisle.height);

  ctx.font = `${11 * px}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.lineWidth = 1.5 * px;

  for (const w of layout.waypoints) {
    if (w.kind === "bay") {
      ctx.strokeStyle = MAP_COLORS.bay;
      ctx.strokeRect(w.x - BAY_SIZE / 2, w.y - BAY_SIZE / 2, BAY_SIZE, BAY_SIZE);
    } else if (w.kind === "dock") {
      // Filled first so the access lane's rounded end doesn't show inside the box.
      ctx.fillStyle = MAP_COLORS.floor;
      ctx.fillRect(
        w.x - DOCK_SIZE.width / 2,
        w.y - DOCK_SIZE.height / 2,
        DOCK_SIZE.width,
        DOCK_SIZE.height,
      );
      ctx.strokeStyle = MAP_COLORS.dock;
      ctx.strokeRect(
        w.x - DOCK_SIZE.width / 2,
        w.y - DOCK_SIZE.height / 2,
        DOCK_SIZE.width,
        DOCK_SIZE.height,
      );
      ctx.fillStyle = MAP_COLORS.label;
      ctx.fillText(w.label ?? w.id, w.x, w.y + DOCK_SIZE.height / 2 + 2 * px);
    }
  }
}
