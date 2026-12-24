import type { FleetSource } from "./types";
import { WebSocketFleetSource } from "./websocket-fleet-source";

export type { ConnectionStatus, DeltaBatch, FleetSource } from "./types";

const DEFAULT_WS_URL = "ws://localhost:8080";

/** The one place that picks a concrete source. Phase 5 adds the demo-mode fallback here. */
export function createFleetSource(): FleetSource {
  return new WebSocketFleetSource(import.meta.env.VITE_WS_URL ?? DEFAULT_WS_URL);
}
