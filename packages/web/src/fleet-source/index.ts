import { LocalFleetSource } from "./local/local-fleet-source";
import type { FleetSource } from "./types";
import { WebSocketFleetSource } from "./websocket-fleet-source";

export type { ConnectionStatus, DeltaBatch, FleetSource } from "./types";

const DEFAULT_WS_URL = "ws://localhost:8080";

/**
 * The one place that picks a concrete source. `?demo` in the URL runs the
 * simulation in the browser instead of connecting to a server. (Step 3 adds
 * an automatic fallback when the server can't be reached.)
 */
export function createFleetSource(): FleetSource {
  if (new URLSearchParams(window.location.search).has("demo")) return new LocalFleetSource();
  return new WebSocketFleetSource(import.meta.env.VITE_WS_URL ?? DEFAULT_WS_URL);
}
