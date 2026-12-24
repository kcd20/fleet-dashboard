import type { WarehouseLayout } from "@fleet/shared";
import type { FleetState } from "../store/fleet-store";
import { fitCamera } from "./camera";
import type { Camera, Size } from "./camera";
import { MAP_COLORS } from "./colors";
import { drawLayout } from "./draw-layout";
import { drawRobots } from "./draw-robots";
import { MotionTracker } from "./motion";

export interface MapRendererOptions {
  layout: WarehouseLayout;
  /** Called every frame. Reads the store directly, so robot movement never touches React. */
  getState: () => Pick<FleetState, "robots" | "clockOffset">;
}

export interface MapRenderer {
  destroy(): void;
}

/**
 * Owns the canvas: sizing, devicePixelRatio and the requestAnimationFrame
 * loop (architecture rule 2). React mounts the canvas once and never
 * re-renders it.
 */
export function createMapRenderer(
  canvas: HTMLCanvasElement,
  { layout, getState }: MapRendererOptions,
): MapRenderer {
  // alpha: false lets the browser skip compositing the canvas with the page behind it.
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D is not supported");

  let view: Size = { width: 0, height: 0 };
  let dpr = 1;
  let camera: Camera = fitCamera(layout, { width: 1, height: 1 });

  // Size the backing store in device pixels so lines and text are sharp on
  // high-DPI screens, while layout and the camera work in CSS pixels.
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    view = { width: rect.width, height: rect.height };
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    camera = fitCamera(layout, view);
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const motion = new MotionTracker();
  let frame = 0;
  const draw = (animNow: number) => {
    // Moving the window to a screen with a different pixel density changes dpr without a resize.
    if (window.devicePixelRatio !== dpr) resize();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = MAP_COLORS.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // From here on, draw in world metres.
    const s = camera.scale * dpr;
    ctx.setTransform(s, 0, 0, s, camera.x * dpr, camera.y * dpr);
    const px = 1 / camera.scale;
    drawLayout(ctx, layout, px);
    const { robots, clockOffset } = getState();
    drawRobots(ctx, motion.update(robots, clockOffset, animNow, Date.now()), px);

    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);

  return {
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
    },
  };
}
