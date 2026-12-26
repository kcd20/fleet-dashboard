import type { ClientMessage, ServerMessage } from "@fleet/shared";

/** Main thread → simulation worker. */
export type ToWorker =
  | { kind: "start"; robotCount: number; seed?: number }
  | { kind: "client"; message: ClientMessage }
  | { kind: "stop" };

/**
 * Simulation worker → main thread. Server messages are the same objects the
 * WebSocket server sends (structured-cloned, no JSON). `link` stands in for
 * the connection itself, so chaos mode can simulate a dropped connection.
 */
export type FromWorker = { kind: "server"; message: ServerMessage } | { kind: "link"; up: boolean };
