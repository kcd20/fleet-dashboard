import { useRef } from "react";
import type { KeyboardEvent } from "react";
import { countUnread } from "../store/alerts";
import { showSidebarTab, useUi } from "../store/ui-store";
import type { SidebarTab } from "../store/ui-store";
import { useThrottledFleet } from "../store/use-throttled-fleet";
import { AlertLog } from "./alerts/AlertLog";
import { FleetList } from "./fleet-list/FleetList";

const TABS: { id: SidebarTab; label: string }[] = [
  { id: "fleet", label: "Fleet" },
  { id: "alerts", label: "Alerts" },
];

/**
 * The sidebar's two tabs. Both panels stay mounted (the inactive one is
 * hidden) so the fleet list keeps its search, filter and scroll position.
 */
export function Sidebar() {
  const tab = useUi((s) => s.sidebarTab);
  // getState() inside the selector: the throttled hook keeps an older closure between refreshes.
  const unread = useThrottledFleet((s) => countUnread(s.alerts, useUi.getState().alertsReadAt));
  const tabRefs = useRef<Partial<Record<SidebarTab, HTMLButtonElement | null>>>({});

  // Standard tablist keys: arrows move between tabs (and focus follows).
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = tab === "fleet" ? "alerts" : "fleet";
    showSidebarTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <>
      <div
        role="tablist"
        aria-label="Sidebar"
        onKeyDown={onKeyDown}
        className="flex shrink-0 gap-4 border-b border-slate-800 px-4"
      >
        {TABS.map(({ id, label }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={active}
              aria-controls={`panel-${id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => showSidebarTab(id)}
              className={`-mb-px flex items-center gap-1.5 border-b-2 py-2.5 text-xs font-semibold tracking-wider uppercase focus-visible:outline-2 focus-visible:outline-sky-400 ${
                active
                  ? "border-sky-400 text-slate-100"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
              {id === "alerts" && !active && unread > 0 && (
                <span className="rounded-full bg-red-500/20 px-1.5 text-[10px] text-red-300 tabular-nums">
                  {unread > 99 ? "99+" : unread}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      {TABS.map(({ id }) => (
        <div
          key={id}
          role="tabpanel"
          id={`panel-${id}`}
          aria-labelledby={`tab-${id}`}
          hidden={tab !== id}
          className="flex min-h-0 flex-1 flex-col"
        >
          {id === "fleet" ? <FleetList /> : <AlertLog active={tab === "alerts"} />}
        </div>
      ))}
    </>
  );
}
