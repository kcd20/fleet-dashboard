import { useEffect } from "react";
import { AlertToasts } from "./components/alerts/AlertToasts";
import { DEV_TOOLS_ENABLED } from "./components/dev/dev-tools";
import { DevMenu } from "./components/dev/DevMenu";
import { RobotDetail } from "./components/robot-detail/RobotDetail";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import type { FleetSource } from "./fleet-source";
import { FleetMap } from "./map/FleetMap";
import { FpsOverlay } from "./map/FpsOverlay";
import { connectCommands } from "./store/connect-commands";
import { connectFleet } from "./store/connect-fleet";
import { useFleet } from "./store/fleet-store";
import { fleetHistory, startHistorySampler } from "./store/history";
import { useUi } from "./store/ui-store";

export function App({ source }: { source: FleetSource }) {
  const showFps = useUi((s) => s.showFps) && DEV_TOOLS_ENABLED;
  useEffect(() => connectFleet(source), [source]);
  useEffect(() => connectCommands(source), [source]);
  useEffect(() => startHistorySampler(fleetHistory, () => useFleet.getState()), []);

  // Full-height console: top bar, then the map beside a sidebar. Only the
  // sidebar scrolls; the page itself never does.
  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-200">
      <TopBar tools={DEV_TOOLS_ENABLED ? <DevMenu source={source} /> : null} />
      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 p-3">
          <div className="relative h-full overflow-hidden rounded-lg border border-slate-800">
            <FleetMap />
            <AlertToasts />
            {showFps && <FpsOverlay />}
            {/* Floats over the map so opening it doesn't resize the canvas. */}
            <div className="pointer-events-none absolute inset-y-2 right-2 flex items-start">
              <div className="pointer-events-auto max-h-full">
                <RobotDetail />
              </div>
            </div>
          </div>
        </main>
        <aside
          aria-label="Fleet and alerts"
          className="flex w-96 shrink-0 flex-col border-l border-slate-800 bg-slate-900/40"
        >
          <Sidebar />
        </aside>
      </div>
    </div>
  );
}
