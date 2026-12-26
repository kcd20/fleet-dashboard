import type { RobotState, RobotStatus } from "@fleet/shared";
import { memo } from "react";
import { STATUS_COLORS } from "../../map/colors";

/** Fixed row height keeps the virtualizer simple and scrolling exact. */
export const ROW_HEIGHT = 52;

const STATUS_LABEL: Record<RobotStatus, string> = {
  moving: "Moving",
  idle: "Idle",
  charging: "Charging",
  error: "Error",
  offline: "Offline",
};

function batteryColor(battery: number): string {
  if (battery < 15) return "bg-red-400";
  if (battery < 30) return "bg-amber-400";
  return "bg-emerald-400";
}

/**
 * One robot in the list. memo with plain props: the store keeps unchanged
 * robots as the same object, so their rows skip re-rendering.
 */
export const FleetRow = memo(function FleetRow({
  robot,
  status,
  stale,
  selected,
  onSelect,
}: {
  robot: RobotState;
  status: RobotStatus;
  stale: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <div
      id={`robot-row-${robot.id}`}
      role="option"
      aria-selected={selected}
      onClick={() => onSelect(robot.id)}
      style={{ height: ROW_HEIGHT }}
      className={`flex cursor-pointer flex-col justify-center gap-0.5 border-l-2 px-4 text-xs ${
        selected ? "border-amber-400 bg-amber-400/10" : "border-transparent hover:bg-slate-800/50"
      } ${stale ? "opacity-60" : ""}`}
    >
      <div className="flex items-center gap-2">
        <span
          className={`size-2 shrink-0 rounded-full ${stale ? "border border-slate-500" : ""}`}
          style={stale ? undefined : { backgroundColor: STATUS_COLORS[status] }}
          aria-hidden="true"
        />
        <span className="font-medium text-slate-100">{robot.name}</span>
        <span className={status === "error" ? "text-red-300" : "text-slate-400"}>
          {STATUS_LABEL[status]}
          {stale && " (no signal)"}
        </span>
        <span className="ml-auto flex items-center gap-1.5 tabular-nums text-slate-300">
          <span className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-800" aria-hidden="true">
            <span
              className={`block h-full ${batteryColor(robot.battery)}`}
              style={{ width: `${Math.max(0, Math.min(100, robot.battery))}%` }}
            />
          </span>
          <span className="w-8 text-right">{Math.round(robot.battery)}%</span>
        </span>
      </div>
      <div className="truncate pl-4 text-slate-500">{robot.task}</div>
    </div>
  );
});
