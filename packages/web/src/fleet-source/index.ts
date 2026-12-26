import { AutoFleetSource } from "./auto-fleet-source";
import { LocalFleetSource } from "./local/local-fleet-source";
import { resolveServerUrl } from "./server-url";
import type { FleetSource } from "./types";
import { WebSocketFleetSource } from "./websocket-fleet-source";

export type { ConnectionStatus, DeltaBatch, FleetSource, SourceMode } from "./types";

/**
 * The one place that picks a concrete source:
 * - `?demo` in the URL: the in-browser simulation, no server.
 * - a build with no server configured: the in-browser simulation too.
 * - otherwise the server, falling back to the in-browser simulation if it
 *   can't be reached (unless VITE_DEMO_FALLBACK=false, for deployments that
 *   must never show simulated data).
 */
export function createFleetSource(): FleetSource {
  if (new URLSearchParams(window.location.search).has("demo")) return new LocalFleetSource();
  const url = resolveServerUrl(
    import.meta.env.VITE_WS_URL,
    import.meta.env.DEV,
    window.location.protocol,
  );
  if (url === null) return new LocalFleetSource({ reason: "no-server" });
  const server = new WebSocketFleetSource(url);
  if (import.meta.env.VITE_DEMO_FALLBACK === "false") return server;
  return new AutoFleetSource(server, () => new LocalFleetSource());
}
