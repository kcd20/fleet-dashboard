import type { StoreApi } from "zustand";
import type { FleetSource } from "../fleet-source/types";
import { useFleet } from "./fleet-store";
import type { FleetState } from "./fleet-store";
import { createFrameBuffer } from "./frame-buffer";
import type { FrameScheduler } from "./frame-buffer";
import { applyBatch } from "./updates";

/**
 * Wires a FleetSource into the store and connects it. Messages go through the
 * frame buffer, never straight into the store. Returns a cleanup function
 * that disconnects (safe to use as a useEffect cleanup).
 */
export function connectFleet(
  source: FleetSource,
  store: StoreApi<FleetState> = useFleet,
  scheduler?: FrameScheduler,
): () => void {
  const buffer = createFrameBuffer(
    (batch) => store.setState((s) => applyBatch(s, batch)),
    scheduler,
  );

  const unsubscribe = [
    source.onSnapshot((robots) => buffer.pushSnapshot(robots)),
    source.onDelta((delta) => buffer.pushDelta(delta)),
    source.onAlert((alert) => buffer.pushAlert(alert)),
    // Status changes are rare and not robot data, so they can go straight in.
    source.onStatus((connection) => store.setState({ connection })),
    source.onMode((mode) => store.setState({ mode })),
    // Settings are rare too.
    source.onSettings(({ chaos, devControls }) =>
      store.setState({ settings: { chaos, devControls } }),
    ),
  ];
  source.connect();

  return () => {
    // Disconnect first, so the final "offline" status still reaches the store.
    source.disconnect();
    for (const off of unsubscribe) off();
    buffer.dispose();
  };
}
