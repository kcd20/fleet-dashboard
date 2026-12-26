import type { AlertLevel } from "@fleet/shared";
import { useEffect, useState } from "react";
import { useSelection } from "../../store/selection-store";
import { markAlertsRead } from "../../store/ui-store";
import { useThrottledFleet } from "../../store/use-throttled-fleet";
import { alertTime, LEVEL_STYLE } from "./alert-format";

type LevelFilter = "all" | AlertLevel;

const FILTERS: { value: LevelFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "critical", label: "Critical" },
  { value: "warn", label: "Warning" },
];

const focusRing = "focus-visible:outline-2 focus-visible:outline-sky-400";

/**
 * Every alert this session (newest first, capped at 200 by the store).
 * Clicking one selects its robot, which opens the detail drawer and rings it
 * on the map. 200 short rows don't need virtualizing.
 */
export function AlertLog({ active }: { active: boolean }) {
  const [filter, setFilter] = useState<LevelFilter>("all");
  const { alerts, clockOffset } = useThrottledFleet(
    (s) => ({ alerts: s.alerts, clockOffset: s.clockOffset }),
    (a, b) => a.alerts === b.alerts && a.clockOffset === b.clockOffset,
  );
  const selectedId = useSelection((s) => s.selectedId);
  const select = useSelection((s) => s.select);

  // While the log is on screen, everything in it counts as read.
  const newest = alerts[0]?.t;
  useEffect(() => {
    if (active && newest !== undefined) markAlertsRead(newest);
  }, [active, newest]);

  const shown = filter === "all" ? alerts : alerts.filter((a) => a.level === filter);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-4 pt-3 pb-3">
        <div role="group" aria-label="Filter by level" className="flex gap-1">
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={`rounded-full border px-2 py-0.5 text-[11px] ${focusRing} ${
                filter === value
                  ? "border-sky-500/60 bg-sky-500/15 text-sky-200"
                  : "border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 tabular-nums">{shown.length}</span>
      </div>

      <ul
        aria-label="Alert log"
        className="min-h-0 flex-1 overflow-y-auto border-t border-slate-800"
      >
        {shown.length === 0 && (
          <li className="px-4 py-6 text-center text-xs text-slate-500">No alerts yet.</li>
        )}
        {shown.map((alert) => {
          const forSelected = alert.robotId === selectedId;
          return (
            <li key={alert.id}>
              <button
                type="button"
                onClick={() => select(alert.robotId)}
                aria-current={forSelected || undefined}
                className={`flex w-full items-start gap-2 border-l-2 px-4 py-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-400 ${
                  forSelected
                    ? "border-amber-400 bg-amber-400/10"
                    : "border-transparent hover:bg-slate-800/50"
                }`}
              >
                <span
                  className={`mt-px shrink-0 rounded px-1.5 text-[10px] font-semibold ${LEVEL_STYLE[alert.level].badge}`}
                >
                  {alert.level === "critical" ? "CRIT" : "WARN"}
                </span>
                <span className="min-w-0 flex-1 text-slate-200">{alert.message}</span>
                <span className="shrink-0 text-slate-500 tabular-nums">
                  {alertTime(alert, clockOffset)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
