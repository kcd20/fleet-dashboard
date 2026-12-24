import { describe, expect, it } from "vitest";
import { fitCamera, screenToWorld, worldToScreen } from "./camera";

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
