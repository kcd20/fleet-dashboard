import type { RobotStatus } from "@fleet/shared";
import { STATUS_COLORS } from "../map/colors";
import { sameSummary, summarize } from "../store/summary";
import { useThrottledFleet } from "../store/use-throttled-fleet";

const ORDER: { status: RobotStatus; label: string }[] = [
  { status: "moving", label: "Moving" },
  { status: "idle", label: "Idle" },
  { status: "charging", label: "Charging" },
  { status: "error", label: "Error" },
  { status: "offline", label: "Offline" },
];

/** Robots per status, refreshed ~4×/s and only re-rendered when a count changes. */
export function FleetSummary() {
  const summary = useThrottledFleet(
    (s) => summarize(s.robots, s.clockOffset, Date.now()),
    sameSummary,
  );

  return (
    <div className="flex items-center gap-5">
      <ul className="flex items-center gap-4 text-xs" aria-label="Robots by status">
        {ORDER.map(({ status, label }) => (
          <li key={status} className="flex items-center gap-1.5">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: STATUS_COLORS[status] }}
              aria-hidden="true"
            />
            <span className="text-slate-400">{label}</span>
            <span
              className={`font-semibold tabular-nums ${
                status === "error" && summary.error > 0 ? "text-red-300" : "text-slate-100"
              }`}
            >
              {summary[status]}
            </span>
          </li>
        ))}
      </ul>
      <span className="text-xs text-slate-500 tabular-nums">{summary.total} robots</span>
    </div>
  );
}
