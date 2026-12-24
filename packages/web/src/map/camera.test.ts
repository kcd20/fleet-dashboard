import { describe, expect, it } from "vitest";
import {
  clampToView,
  fitCamera,
  panBy,
  screenToWorld,
  worldToScreen,
  zoomAt,
  zoomLimits,
} from "./camera";

describe("camera", () => {
  it("fits a 60×40 m floor into an 800×600 view, centred, with padding", () => {
    const camera = fitCamera({ width: 60, height: 40 }, { width: 800, height: 600 }, 20);
    expect(camera.scale).toBeCloseTo(760 / 60); // width is the tighter fit
    expect(worldToScreen(camera, { x: 0, y: 0 }).x).toBeCloseTo(20);
    expect(worldToScreen(camera, { x: 30, y: 20 })).toEqual({ x: 400, y: 300 }); // centre → centre
  });

  it("converts back and forth exactly", () => {
    const camera = { scale: 12.5, x: -40, y: 33 };
    const p = { x: 17.3, y: 4.2 };
    const back = screenToWorld(camera, worldToScreen(camera, p));
    expect(back.x).toBeCloseTo(p.x);
    expect(back.y).toBeCloseTo(p.y);
  });

  it("never produces a zero or negative scale", () => {
    expect(fitCamera({ width: 60, height: 40 }, { width: 0, height: 0 }).scale).toBeGreaterThan(0);
  });
});

describe("zoomAt", () => {
  const camera = { scale: 10, x: 0, y: 0 };
  const limits = { min: 5, max: 100 };

  it("keeps the point under the cursor fixed", () => {
    const anchor = { x: 200, y: 150 };
    const before = screenToWorld(camera, anchor);
    const zoomed = zoomAt(camera, anchor, 2, limits);
    expect(zoomed.scale).toBe(20);
    const after = screenToWorld(zoomed, anchor);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("stops at the zoom limits", () => {
    expect(zoomAt(camera, { x: 0, y: 0 }, 1000, limits).scale).toBe(100);
    expect(zoomAt(camera, { x: 0, y: 0 }, 0.001, limits).scale).toBe(5);
  });

  it("derives limits from the fitted view", () => {
    expect(zoomLimits({ scale: 20, x: 0, y: 0 })).toEqual({ min: 10, max: 240 });
  });
});

describe("panBy and clampToView", () => {
  const world = { width: 60, height: 40 };
  const view = { width: 800, height: 600 };

  it("pans by screen pixels", () => {
    expect(panBy({ scale: 10, x: 5, y: 5 }, 20, -10)).toEqual({ scale: 10, x: 25, y: -5 });
  });

  it("leaves a camera that shows the floor alone", () => {
    const camera = { scale: 10, x: 100, y: 100 };
    expect(clampToView(camera, world, view)).toEqual(camera);
  });

  it("stops the floor being dragged off any edge", () => {
    // Floor is 600×400 px at this scale; at least 80 px must stay on screen.
    expect(clampToView({ scale: 10, x: 5000, y: 0 }, world, view).x).toBe(720);
    expect(clampToView({ scale: 10, x: -5000, y: 0 }, world, view).x).toBe(-520);
    expect(clampToView({ scale: 10, x: 0, y: 5000 }, world, view).y).toBe(520);
  });
});
