import { useEffect, useRef } from "react";
import { useFleet } from "../store/fleet-store";
import { warehouseLayout } from "./layout";
import { createMapRenderer } from "./renderer";

/**
 * Mounts the canvas and hands it to the renderer. This component subscribes
 * to nothing, so it renders once; all drawing happens in the renderer's own
 * animation loop.
 */
export function FleetMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = createMapRenderer(canvas, {
      layout: warehouseLayout,
      getRobots: () => useFleet.getState().robots,
    });
    return () => renderer.destroy();
  }, []);

  return (
    <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Warehouse map" />
  );
}
