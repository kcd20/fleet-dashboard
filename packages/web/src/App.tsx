import { useEffect } from "react";
import { RobotTable } from "./components/RobotTable";
import { TopBar } from "./components/TopBar";
import type { FleetSource } from "./fleet-source";
import { FleetMap } from "./map/FleetMap";
import { connectFleet } from "./store/connect-fleet";

export function App({ source }: { source: FleetSource }) {
  useEffect(() => connectFleet(source), [source]);

  // Full-height console: top bar, then the map beside a sidebar. Only the
  // sidebar scrolls; the page itself never does.
  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-200">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 p-3">
          <div className="h-full overflow-hidden rounded-lg border border-slate-800">
            <FleetMap />
          </div>
        </main>
        <aside
          aria-label="Fleet"
          className="flex w-96 shrink-0 flex-col border-l border-slate-800 bg-slate-900/40"
        >
          <h2 className="px-4 pt-3 pb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
            Fleet
          </h2>
          {/* Temporary: the wide Phase 1 table scrolls sideways here until step 2's list replaces it. */}
          <div className="min-h-0 flex-1 overflow-auto">
            <RobotTable />
          </div>
        </aside>
      </div>
    </div>
  );
}
