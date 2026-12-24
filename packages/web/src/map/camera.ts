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
