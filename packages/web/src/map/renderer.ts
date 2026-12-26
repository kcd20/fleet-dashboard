import type { WarehouseLayout } from "@fleet/shared";
import type { FleetState } from "../store/fleet-store";
import {
  clampToView,
  fitCamera,
  panBy,
  screenToWorld,
  worldToScreen,
  zoomAt,
  zoomLimits,
} from "./camera";
import type { Camera, Point, Size, ZoomLimits } from "./camera";
import { MAP_COLORS } from "./colors";
import { drawLayout } from "./draw-layout";
import { drawRobots, drawSelection, robotRadius } from "./draw-robots";
import { hitTest } from "./hit-test";
import { attachViewInput } from "./interaction";
import type { ViewControl } from "./interaction";
import { MotionTracker } from "./motion";
import type { DrawnRobot } from "./motion";
import { createTooltip } from "./tooltip";

/** Robots are small; anything within this many CSS px of one counts as a hit. */
const MIN_HIT_RADIUS_PX = 10;

export interface MapRendererOptions {
  layout: WarehouseLayout;
  /** Called every frame. Reads the store directly, so robot movement never touches React. */
  getState: () => Pick<FleetState, "robots" | "clockOffset">;
  /** Read every frame, like getState. */
  getSelectedId: () => string | null;
  onSelect: (id: string | null) => void;
  /** Read on each click: when true, a click picks a floor position instead of selecting. */
  isPicking: () => boolean;
  /** A floor position (metres) clicked while picking. */
  onPick: (at: Point) => void;
  /** An element the renderer positions and fills as the hover tooltip. */
  tooltip: HTMLElement;
}

export interface MapRenderer {
  /** Fit the whole warehouse in view again. */
  resetView(): void;
  destroy(): void;
}

/**
 * Owns the canvas: sizing, devicePixelRatio and the requestAnimationFrame
 * loop (architecture rule 2). React mounts the canvas once and never
 * re-renders it.
 */
export function createMapRenderer(
  canvas: HTMLCanvasElement,
  {
    layout,
    getState,
    getSelectedId,
    onSelect,
    isPicking,
    onPick,
    tooltip: tooltipEl,
  }: MapRendererOptions,
): MapRenderer {
  // alpha: false lets the browser skip compositing the canvas with the page behind it.
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D is not supported");

  let view: Size = { width: 0, height: 0 };
  let dpr = 1;
  let camera: Camera = fitCamera(layout, { width: 1, height: 1 });
  let limits: ZoomLimits = zoomLimits(camera);
  // Until the user pans or zooms, keep the floor fitted as the view resizes;
  // afterwards, keep their view (just clamped so the floor stays visible).
  let userMoved = false;
  let pointer: Point | null = null;
  /** What was drawn last frame, so clicks hit what the user actually sees. */
  let drawn: DrawnRobot[] = [];

  // Size the backing store in device pixels so lines and text are sharp on
  // high-DPI screens, while layout and the camera work in CSS pixels.
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    view = { width: rect.width, height: rect.height };
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const fitted = fitCamera(layout, view);
    limits = zoomLimits(fitted);
    camera = userMoved ? clampToView(camera, layout, view) : fitted;
  };

  const moveCamera = (next: Camera) => {
    camera = clampToView(next, layout, view);
    userMoved = true;
  };
  const robotAt = (at: Point) =>
    hitTest(
      drawn,
      screenToWorld(camera, at),
      Math.max(robotRadius(1 / camera.scale), MIN_HIT_RADIUS_PX / camera.scale),
    );

  const control: ViewControl = {
    pan: (dx, dy) => moveCamera(panBy(camera, dx, dy)),
    zoom: (anchor, factor) => moveCamera(zoomAt(camera, anchor, factor, limits)),
    reset: () => {
      userMoved = false;
      camera = fitCamera(layout, view);
    },
    click: (at) => {
      if (isPicking()) onPick(screenToWorld(camera, at));
      // Clicking empty floor clears the selection.
      else onSelect(robotAt(at)?.id ?? null);
    },
    hover: (at) => {
      pointer = at;
    },
    clearSelection: () => onSelect(null),
  };
  const tooltip = createTooltip(tooltipEl);
  const detachInput = attachViewInput(canvas, control);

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
    drawn = motion.update(robots, clockOffset, animNow, Date.now());
    drawRobots(ctx, drawn, px);

    const selectedId = getSelectedId();
    const selected = selectedId === null ? undefined : drawn.find((r) => r.id === selectedId);
    if (selected) drawSelection(ctx, selected, px);

    // Re-checked every frame: robots move under a still cursor.
    const hovered = pointer ? robotAt(pointer) : null;
    const cursor =
      canvas.style.cursor === "grabbing"
        ? "grabbing"
        : isPicking()
          ? "crosshair"
          : hovered
            ? "pointer"
            : "";
    if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
    tooltip.update(
      hovered ? (robots.get(hovered.id) ?? null) : null,
      hovered ? worldToScreen(camera, hovered) : { x: 0, y: 0 },
      view,
      hovered?.stale ?? false,
    );

    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);

  return {
    resetView: () => control.reset(),
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      detachInput();
    },
  };
}
