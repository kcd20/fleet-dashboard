import { useEffect } from "react";
import { RobotTable } from "./components/RobotTable";
import type { FleetSource } from "./fleet-source";
import { FleetMap } from "./map/FleetMap";
import { connectFleet } from "./store/connect-fleet";
import { useFleet } from "./store/fleet-store";

export function App({ source }: { source: FleetSource }) {
  useEffect(() => connectFleet(source), [source]);

  // Both selectors return primitives, so this only re-renders when they change.
  const connection = useFleet((s) => s.connection);
  const robotCount = useFleet((s) => s.robots.size);

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-slate-200">
      <h1 className="text-xl font-semibold">Fleet Dashboard</h1>
      <p className="mb-4 text-slate-400">
        Connection: {connection} · {robotCount} robots
      </p>
      <div className="mb-6 h-[60vh] overflow-hidden rounded-lg border border-slate-800">
        <FleetMap />
      </div>
      <RobotTable />
    </main>
  );
}
