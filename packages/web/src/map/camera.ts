export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/**
 * Maps world metres to screen (CSS) pixels: screen = world × scale + offset.
 * Keeping it this simple (no rotation) makes the inverse trivial, which
 * pan, zoom and hit testing all rely on.
 */
export interface Camera {
  /** CSS pixels per metre. */
  scale: number;
  x: number;
  y: number;
}

/** Scales and centres the whole floor in the view, with some padding. */
export function fitCamera(world: Size, view: Size, padding = 24): Camera {
  const scale = Math.max(
    0.01, // never zero/negative, even in a tiny or hidden view
    Math.min((view.width - padding * 2) / world.width, (view.height - padding * 2) / world.height),
  );
  return {
    scale,
    x: (view.width - world.width * scale) / 2,
    y: (view.height - world.height * scale) / 2,
  };
}

export function worldToScreen(camera: Camera, p: Point): Point {
  return { x: p.x * camera.scale + camera.x, y: p.y * camera.scale + camera.y };
}

export function screenToWorld(camera: Camera, p: Point): Point {
  return { x: (p.x - camera.x) / camera.scale, y: (p.y - camera.y) / camera.scale };
}

export interface ZoomLimits {
  min: number;
  max: number;
}

/** From half the fitted size (some space around the floor) to 12× (a robot fills a good part of the view). */
export function zoomLimits(fitted: Camera): ZoomLimits {
  return { min: fitted.scale * 0.5, max: fitted.scale * 12 };
}

/** Zooms by `factor`, keeping the world point under `anchor` (e.g. the cursor) where it is on screen. */
export function zoomAt(camera: Camera, anchor: Point, factor: number, limits: ZoomLimits): Camera {
  const scale = clamp(camera.scale * factor, limits.min, limits.max);
  const world = screenToWorld(camera, anchor);
  return { scale, x: anchor.x - world.x * scale, y: anchor.y - world.y * scale };
}

export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return { ...camera, x: camera.x + dx, y: camera.y + dy };
}

/** Keeps at least `margin` CSS px of the floor on screen, so it can't be dragged out of sight. */
export function clampToView(camera: Camera, world: Size, view: Size, margin = 80): Camera {
  const w = world.width * camera.scale;
  const h = world.height * camera.scale;
  const mx = Math.min(margin, w);
  const my = Math.min(margin, h);
  return {
    ...camera,
    x: clamp(camera.x, mx - w, view.width - mx),
    y: clamp(camera.y, my - h, view.height - my),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
