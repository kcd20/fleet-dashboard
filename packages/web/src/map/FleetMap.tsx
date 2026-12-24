import { useEffect, useRef } from "react";
import { useFleet } from "../store/fleet-store";
import { warehouseLayout } from "./layout";
import { createMapRenderer } from "./renderer";
import type { MapRenderer } from "./renderer";

/**
 * Mounts the canvas and hands it to the renderer. This component subscribes
 * to nothing, so it renders once; all drawing happens in the renderer's own
 * animation loop.
 */
export function FleetMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<MapRenderer | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = createMapRenderer(canvas, {
      layout: warehouseLayout,
      getState: () => useFleet.getState(),
    });
    rendererRef.current = renderer;
    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-full w-full">
      <canvas
        ref={canvasRef}
        // touch-none: let drags pan the map instead of scrolling the page on touch screens.
        className="block h-full w-full cursor-grab touch-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-400"
        tabIndex={0}
        role="img"
        aria-label="Warehouse map. Drag or use the arrow keys to pan, scroll or press plus and minus to zoom, double-click or press 0 to reset the view."
      />
      <button
        type="button"
        onClick={() => rendererRef.current?.resetView()}
        className="absolute top-2 right-2 rounded border border-slate-700 bg-slate-900/80 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        Reset view
      </button>
    </div>
  );
}
