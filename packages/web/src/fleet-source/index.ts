import { AutoFleetSource } from "./auto-fleet-source";
import { LocalFleetSource } from "./local/local-fleet-source";
import type { FleetSource } from "./types";
import { WebSocketFleetSource } from "./websocket-fleet-source";

export type { ConnectionStatus, DeltaBatch, FleetSource, SourceMode } from "./types";

const DEFAULT_WS_URL = "ws://localhost:8080";

/**
 * The one place that picks a concrete source:
 * - `?demo` in the URL: the in-browser simulation, no server.
 * - otherwise the server, falling back to the in-browser simulation if it
 *   can't be reached (unless VITE_DEMO_FALLBACK=false, for deployments that
 *   must never show simulated data).
 */
export function createFleetSource(): FleetSource {
  if (new URLSearchParams(window.location.search).has("demo")) return new LocalFleetSource();
  const server = new WebSocketFleetSource(import.meta.env.VITE_WS_URL ?? DEFAULT_WS_URL);
  if (import.meta.env.VITE_DEMO_FALLBACK === "false") return server;
  return new AutoFleetSource(server, () => new LocalFleetSource());
}
