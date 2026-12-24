import { useEffect } from "react";
import type { FleetSource } from "./fleet-source";
import { connectFleet } from "./store/connect-fleet";
import { useFleet } from "./store/fleet-store";

export function App({ source }: { source: FleetSource }) {
  useEffect(() => connectFleet(source), [source]);

  // Temporary readout to confirm data is flowing; the live table replaces it in step 5.
  // Both selectors return primitives, so this only re-renders when they change.
  const connection = useFleet((s) => s.connection);
  const robotCount = useFleet((s) => s.robots.size);

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-slate-200">
      <h1 className="text-xl font-semibold">Fleet Dashboard</h1>
      <p className="text-slate-400">
        Connection: {connection} · {robotCount} robots
      </p>
    </main>
  );
}
