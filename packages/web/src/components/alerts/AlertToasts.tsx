import { useState } from "react";
import { selectToasts } from "../../store/alerts";
import { useSelection } from "../../store/selection-store";
import { showSidebarTab } from "../../store/ui-store";
import { useThrottledFleet } from "../../store/use-throttled-fleet";
import { alertTime, LEVEL_STYLE } from "./alert-format";

const focusRing = "focus-visible:outline-2 focus-visible:outline-sky-400";

/**
 * Pop-ups for new critical alerts, over the top-left of the map. Toasts are
 * derived from the store's alert list (throttled, ~4 Hz) and expire on their
 * own after 8 s; only the dismissed ids are local state. Dismissing one lets
 * the next waiting alert take its place.
 */
export function AlertToasts() {
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());
  // A tiny component, so it simply re-renders at the throttled rate; time
  // passing is what expires toasts, and the hook also refreshes every second.
  const { alerts, clockOffset, now } = useThrottledFleet((s) => ({
    alerts: s.alerts,
    clockOffset: s.clockOffset,
    now: Date.now(),
  }));
  const { toasts, more } = selectToasts(alerts, dismissed, clockOffset, now);

  const dismiss = (id: string) => setDismissed((prev) => new Set(prev).add(id));
  const show = (id: string, robotId: string) => {
    useSelection.getState().select(robotId);
    dismiss(id);
  };

  return (
    <div
      aria-live="polite"
      aria-label="New alerts"
      className="pointer-events-none absolute top-2 left-2 flex w-80 flex-col gap-2"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-2 rounded-md border border-l-4 border-slate-700 bg-slate-900/95 p-2.5 shadow-lg ${LEVEL_STYLE[toast.level].border}`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px]">
              <span className={`rounded px-1.5 font-semibold ${LEVEL_STYLE[toast.level].badge}`}>
                {LEVEL_STYLE[toast.level].label}
              </span>
              <span className="text-slate-500 tabular-nums">{alertTime(toast, clockOffset)}</span>
            </div>
            <p className="mt-1 text-sm text-slate-100">{toast.message}</p>
            <button
              type="button"
              onClick={() => show(toast.id, toast.robotId)}
              className={`mt-1.5 rounded text-xs font-medium text-sky-300 hover:text-sky-200 ${focusRing}`}
            >
              Show robot
            </button>
          </div>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            aria-label="Dismiss alert"
            className={`rounded px-1 text-base leading-none text-slate-500 hover:bg-slate-800 hover:text-slate-200 ${focusRing}`}
          >
            ×
          </button>
        </div>
      ))}
      {more > 0 && (
        <button
          type="button"
          onClick={() => showSidebarTab("alerts")}
          className={`pointer-events-auto self-start rounded-md border border-slate-700 bg-slate-900/95 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 ${focusRing}`}
        >
          +{more} more in the alert log
        </button>
      )}
    </div>
  );
}
