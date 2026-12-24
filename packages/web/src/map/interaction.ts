import type { Point } from "./camera";

/** What input handling may do. The renderer owns the camera and decides what a click hits. */
export interface ViewControl {
  pan(dx: number, dy: number): void;
  zoom(anchor: Point, factor: number): void;
  reset(): void;
  /** A press that didn't turn into a drag, at a point in CSS px. */
  click(at: Point): void;
  /** Where the pointer is over the map, or null when it leaves or a drag starts. */
  hover(at: Point | null): void;
  clearSelection(): void;
}

/** A press that moves less than this is a click (selection), not a drag. */
const DRAG_THRESHOLD_PX = 4;
const KEY_PAN_PX = 60;
const KEY_ZOOM = 1.25;

/**
 * Pointer, wheel and keyboard input for the map. Returns a cleanup function.
 * Pointer events cover mouse, pen and touch with one code path.
 */
export function attachViewInput(canvas: HTMLCanvasElement, view: ViewControl): () => void {
  let drag: {
    id: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null = null;

  const local = (e: { clientX: number; clientY: number }): Point => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId); // keep receiving moves even outside the canvas
    drag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) {
      // Touch has no hover; a finger resting on the map shouldn't pop tooltips.
      if (e.pointerType !== "touch") view.hover(local(e));
      return;
    }
    if (
      !drag.moved &&
      Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > DRAG_THRESHOLD_PX
    ) {
      drag.moved = true;
      canvas.style.cursor = "grabbing";
      view.hover(null);
    }
    if (drag.moved) view.pan(e.clientX - drag.lastX, e.clientY - drag.lastY);
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
  };

  const onPointerEnd = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const wasClick = !drag.moved && e.type === "pointerup";
    drag = null;
    canvas.style.cursor = "";
    if (wasClick) view.click(local(e));
  };

  const onPointerLeave = () => view.hover(null);

  const onWheel = (e: WheelEvent) => {
    e.preventDefault(); // zoom the map, don't scroll the page
    // Lines/pages → pixels, so mice and trackpads zoom at similar speeds.
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    // Trackpad pinch arrives as a wheel event with ctrlKey and small deltas.
    view.zoom(local(e), Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0015)));
  };

  const onDoubleClick = () => view.reset();

  const onKeyDown = (e: KeyboardEvent) => {
    const centre = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
    const actions: Record<string, () => void> = {
      ArrowLeft: () => view.pan(KEY_PAN_PX, 0),
      ArrowRight: () => view.pan(-KEY_PAN_PX, 0),
      ArrowUp: () => view.pan(0, KEY_PAN_PX),
      ArrowDown: () => view.pan(0, -KEY_PAN_PX),
      "+": () => view.zoom(centre, KEY_ZOOM),
      "=": () => view.zoom(centre, KEY_ZOOM), // + without Shift on most keyboards
      "-": () => view.zoom(centre, 1 / KEY_ZOOM),
      "0": () => view.reset(),
      Escape: () => view.clearSelection(),
    };
    const action = actions[e.key];
    if (!action || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); // arrow keys would otherwise scroll the page
    action();
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false }); // passive: false so preventDefault works
  canvas.addEventListener("dblclick", onDoubleClick);
  canvas.addEventListener("keydown", onKeyDown);

  return () => {
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerEnd);
    canvas.removeEventListener("pointercancel", onPointerEnd);
    canvas.removeEventListener("pointerleave", onPointerLeave);
    canvas.removeEventListener("wheel", onWheel);
    canvas.removeEventListener("dblclick", onDoubleClick);
    canvas.removeEventListener("keydown", onKeyDown);
  };
}
