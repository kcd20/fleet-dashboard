import { useEffect, useRef } from "react";
import { useFleet } from "../store/fleet-store";
import { cancelPicking, useCommands } from "../store/command-store";
import { useSelection } from "../store/selection-store";
import { warehouseLayout } from "./layout";
import { createMapRenderer } from "./renderer";
import type { MapRenderer } from "./renderer";

function isPickingForSelected(): boolean {
  const { pickingFor } = useCommands.getState();
  return pickingFor !== null && pickingFor === useSelection.getState().selectedId;
}

/**
 * Mounts the canvas and hands it to the renderer. This component subscribes
 * to nothing, so it renders once; all drawing, selection highlighting and the
 * hover tooltip happen in the renderer's own animation loop.
 */
export function FleetMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<MapRenderer | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const tooltip = tooltipRef.current;
    if (!canvas || !tooltip) return;
    const renderer = createMapRenderer(canvas, {
      layout: warehouseLayout,
      getState: () => useFleet.getState(),
      getSelectedId: () => useSelection.getState().selectedId,
      onSelect: (id) => useSelection.getState().select(id),
      // Picking only counts for the robot still selected; selecting another robot ends it.
      isPicking: () => isPickingForSelected(),
      onPick: (at) => {
        const robotId = isPickingForSelected() ? useCommands.getState().pickingFor : null;
        cancelPicking();
        if (robotId) {
          // Decimetres are plenty: the server snaps the target to the nearest waypoint.
          const target = { x: Math.round(at.x * 10) / 10, y: Math.round(at.y * 10) / 10 };
          useCommands.getState().send?.(robotId, "goto", target);
        }
      },
      tooltip,
    });
    rendererRef.current = renderer;
    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        // touch-none: let drags pan the map instead of scrolling the page on touch screens.
        className="block h-full w-full cursor-grab touch-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-400"
        tabIndex={0}
        role="img"
        aria-label="Warehouse map. Click a robot to select it, Escape to clear. Drag or use the arrow keys to pan, scroll or press plus and minus to zoom, double-click or press 0 to reset the view."
      />
      {/* Filled and positioned by the renderer every frame; React never touches it after mount. */}
      <div
        ref={tooltipRef}
        hidden
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 rounded border border-slate-700 bg-slate-900/95 px-2 py-1 text-xs whitespace-pre text-slate-200 shadow-lg"
      />
      <button
        type="button"
        onClick={() => rendererRef.current?.resetView()}
        className="absolute bottom-2 left-2 rounded border border-slate-700 bg-slate-900/80 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        Reset view
      </button>
    </div>
  );
}
