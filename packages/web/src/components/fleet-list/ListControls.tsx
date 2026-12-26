import { STATUS_COLORS } from "../../map/colors";
import type { ListOptions, SortKey, StatusFilter } from "./list-model";

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "moving", label: "Moving" },
  { value: "idle", label: "Idle" },
  { value: "charging", label: "Charging" },
  { value: "error", label: "Error" },
  { value: "offline", label: "Offline" },
];

const focusRing = "focus-visible:outline-2 focus-visible:outline-sky-400";

export function ListControls({
  options,
  onChange,
}: {
  options: ListOptions;
  onChange: (next: ListOptions) => void;
}) {
  const set = (patch: Partial<ListOptions>) => onChange({ ...options, ...patch });

  return (
    <div className="space-y-2 px-4 pb-3">
      <input
        type="search"
        value={options.query}
        onChange={(e) => set({ query: e.target.value })}
        placeholder="Search name or task…"
        aria-label="Search robots by name or task"
        className={`w-full rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 ${focusRing}`}
      />

      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1">
        {FILTERS.map(({ value, label }) => {
          const active = options.status === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => set({ status: value })}
              className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${focusRing} ${
                active
                  ? "border-sky-500/60 bg-sky-500/15 text-sky-200"
                  : "border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
              }`}
            >
              {value !== "all" && (
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: STATUS_COLORS[value] }}
                  aria-hidden="true"
                />
              )}
              {label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-400">
        <label htmlFor="fleet-sort">Sort by</label>
        <select
          id="fleet-sort"
          value={options.sortKey}
          onChange={(e) => set({ sortKey: e.target.value as SortKey })}
          className={`rounded-md border border-slate-800 bg-slate-950 px-1.5 py-1 text-slate-200 ${focusRing}`}
        >
          <option value="name">Name</option>
          <option value="battery">Battery</option>
          <option value="status">Status</option>
        </select>
        <button
          type="button"
          onClick={() => set({ sortDir: options.sortDir === "asc" ? "desc" : "asc" })}
          aria-label={
            options.sortDir === "asc"
              ? "Ascending, click for descending"
              : "Descending, click for ascending"
          }
          className={`rounded-md border border-slate-800 px-1.5 py-1 text-slate-300 hover:border-slate-700 ${focusRing}`}
        >
          {options.sortDir === "asc" ? "↑" : "↓"}
        </button>
      </div>
    </div>
  );
}
