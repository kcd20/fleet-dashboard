import type { RobotState } from "@fleet/shared";
import type { Point, Size } from "./camera";

const OFFSET_PX = 14;

/**
 * The hover tooltip, driven by the renderer's animation loop rather than
 * React (rule 2): it follows a moving robot every frame. Text is only
 * rewritten when it changes, so most frames just move the element.
 */
export function createTooltip(el: HTMLElement) {
  let lastText = "";
  let width = 0;

  return {
    /** Show `robot`'s details next to `at` (CSS px in the map), or hide when robot is null. */
    update(robot: RobotState | null, at: Point, view: Size, stale: boolean) {
      if (!robot) {
        if (lastText !== "") {
          el.hidden = true;
          lastText = "";
        }
        return;
      }
      const text = describe(robot, stale);
      if (text !== lastText) {
        el.textContent = text;
        el.hidden = false;
        lastText = text;
        width = el.offsetWidth; // measure only when the text changes
      }
      // Flip to the left of the robot near the right edge, so it isn't cut off.
      const x = at.x + OFFSET_PX + width > view.width ? at.x - OFFSET_PX - width : at.x + OFFSET_PX;
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(at.y + OFFSET_PX)}px)`;
    },
  };
}

function describe(robot: RobotState, stale: boolean): string {
  const status = stale ? `${robot.status} (stale)` : robot.status;
  return `${robot.name} · ${status} · ${Math.round(robot.battery)}%\n${robot.task ?? ""}`;
}
