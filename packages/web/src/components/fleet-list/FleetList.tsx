import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { useSelection } from "../../store/selection-store";
import { useThrottledFleet } from "../../store/use-throttled-fleet";
import { FleetRow, ROW_HEIGHT } from "./FleetRow";
import { buildRows, DEFAULT_LIST_OPTIONS } from "./list-model";
import { ListControls } from "./ListControls";

/**
 * The sidebar's robot list (architecture rules 3 and 4): refreshed at most
 * ~4×/s through a throttled subscription, and virtualized so only the rows
 * in view exist in the DOM, whether the fleet is 50 robots or 1,000.
 *
 * Keyboard: the list is one Tab stop; arrow keys / Home / End move the
 * selection, Escape clears it. Tabbing through 1,000 rows would be useless.
 */
export function FleetList() {
  const [options, setOptions] = useState(DEFAULT_LIST_OPTIONS);
  // Date.now() is read in the throttled callback, not during render, so the
  // list (staleness, ordering) stays a pure function of what it's given.
  const { robots, clockOffset, now } = useThrottledFleet((s) => ({
    robots: s.robots,
    clockOffset: s.clockOffset,
    now: Date.now(),
  }));
  const rows = useMemo(
    () => buildRows(robots.values(), options, clockOffset, now),
    [robots, options, clockOffset, now],
  );

  const selectedId = useSelection((s) => s.selectedId);
  const select = useSelection((s) => s.select);
  const selectedIndex = rows.findIndex((r) => r.robot.id === selectedId);

  const scrollRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library -- the virtualizer is read fresh each render; nothing memoises it
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    getItemKey: (index) => rows[index]?.robot.id ?? index,
    overscan: 10,
  });

  // Bring a newly selected robot into view (e.g. clicked on the map), once
  // per selection, so the list doesn't fight the user's own scrolling.
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (selectedId === scrolledFor.current || selectedIndex < 0) return;
    scrolledFor.current = selectedId;
    virtualizer.scrollToIndex(selectedIndex, { align: "auto" });
  }, [selectedId, selectedIndex, virtualizer]);

  const onKeyDown = (e: KeyboardEvent) => {
    const last = rows.length - 1;
    const next: Record<string, number> = {
      ArrowDown: Math.min(last, selectedIndex + 1),
      ArrowUp: Math.max(0, selectedIndex < 0 ? 0 : selectedIndex - 1),
      Home: 0,
      End: last,
    };
    if (e.key === "Escape") {
      select(null);
    } else if (e.key in next && last >= 0) {
      const index = next[e.key] ?? 0;
      const row = rows[index];
      if (row) select(row.robot.id);
    } else {
      return;
    }
    e.preventDefault();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-baseline justify-between px-4 pt-3 pb-2">
        <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">Fleet</h2>
        <span className="text-xs text-slate-500 tabular-nums">
          {rows.length === robots.size ? `${robots.size}` : `${rows.length} of ${robots.size}`}
        </span>
      </div>
      <ListControls options={options} onChange={setOptions} />

      <div
        ref={scrollRef}
        role="listbox"
        tabIndex={0}
        aria-label="Robots"
        aria-activedescendant={selectedIndex >= 0 ? `robot-row-${selectedId}` : undefined}
        onKeyDown={onKeyDown}
        className="min-h-0 flex-1 overflow-y-auto border-t border-slate-800 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-400"
      >
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-500">
            {robots.size === 0 ? "Waiting for robots…" : "No robots match."}
          </p>
        ) : (
          <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((item) => {
              const row = rows[item.index];
              if (!row) return null;
              return (
                <div
                  key={item.key}
                  className="absolute top-0 left-0 w-full"
                  style={{ transform: `translateY(${item.start}px)` }}
                >
                  <FleetRow
                    robot={row.robot}
                    status={row.status}
                    stale={row.stale}
                    selected={row.robot.id === selectedId}
                    onSelect={select}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
