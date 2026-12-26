import type { AckMessage, CommandMessage, ServerMessage } from "@fleet/shared";
import { WebSocket, WebSocketServer } from "ws";
import { applyCommand, createSimulation, getSnapshot, tick } from "../engine";
import type { Chaos } from "./chaos";
import { parseClientMessage } from "./protocol";

export interface FleetServerOptions {
  /** 0 picks a free port (used by tests). */
  port: number;
  robotCount: number;
  seed?: number;
  chaos?: Chaos | null;
  tickMs?: number;
  /** Simulated command latency before the command is applied and acked. */
  ackDelayMs?: readonly [number, number];
  /** Accept reset messages (change the robot count). Default true. */
  allowReset?: boolean;
  log?: (message: string) => void;
}

export interface FleetServer {
  /** The actual port, useful when started with port 0. */
  port: number;
  clientCount(): number;
  close(): Promise<void>;
}

/** A client this far behind can't keep up; drop it so it reconnects and gets a fresh snapshot. */
const MAX_BUFFERED_BYTES = 4 * 1024 * 1024;

export async function startFleetServer(options: FleetServerOptions): Promise<FleetServer> {
  const {
    robotCount,
    seed,
    chaos = null,
    tickMs = 100,
    ackDelayMs = [200, 800],
    allowReset = true,
  } = options;
  const log = options.log ?? (() => {});
  const newSimulation = (count: number) =>
    createSimulation(seed === undefined ? { robotCount: count } : { robotCount: count, seed });
  let sim = newSimulation(robotCount);
  /** Bumped on every reset, so commands sent before it don't land on the new fleet. */
  let generation = 0;
  const timers = new Set<NodeJS.Timeout>();

  const wss = new WebSocketServer({ port: options.port, maxPayload: 64 * 1024 });
  await new Promise<void>((resolve, reject) => {
    wss.once("listening", resolve);
    wss.once("error", reject);
  });

  const later = (ms: number, fn: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  };

  const send = (ws: WebSocket, message: ServerMessage | string) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(typeof message === "string" ? message : JSON.stringify(message));
    }
  };

  const handleCommand = (ws: WebSocket, command: CommandMessage) => {
    const delay = ackDelayMs[0] + Math.random() * (ackDelayMs[1] - ackDelayMs[0]);
    const sentIn = generation;
    later(delay, () => {
      const result =
        sentIn === generation
          ? applyCommand(sim, command)
          : { ok: false as const, reason: "Simulation was reset" };
      const ack: AckMessage = result.ok
        ? { type: "ack", commandId: command.commandId, ok: true }
        : { type: "ack", commandId: command.commandId, ok: false, reason: result.reason };
      // Under chaos the command still takes effect; only the ack is lost or late,
      // which is the realistic failure (the client can't tell which happened).
      const extra = chaos ? chaos.ackDelay() : 0;
      if (extra === null) return;
      later(extra, () => send(ws, ack));
    });
  };

  const handleReset = (count: number) => {
    if (!allowReset) {
      log(`reset to ${count} robots refused (ALLOW_RESET is off)`);
      return;
    }
    sim = newSimulation(count);
    generation++;
    log(`reset to ${count} robots`);
    const snapshot = JSON.stringify({
      type: "snapshot",
      robots: getSnapshot(sim),
    } satisfies ServerMessage);
    for (const ws of wss.clients) send(ws, snapshot);
  };

  wss.on("connection", (ws) => {
    log(`client connected (${wss.clients.size} total)`);
    send(ws, { type: "snapshot", robots: getSnapshot(sim) });
    ws.on("message", (data, isBinary) => {
      if (isBinary) return;
      const parsed = parseClientMessage(rawToString(data));
      if (parsed.ok) {
        if (parsed.message.type === "reset") handleReset(parsed.message.robotCount);
        else handleCommand(ws, parsed.message);
      } else if (parsed.commandId !== undefined) {
        send(ws, { type: "ack", commandId: parsed.commandId, ok: false, reason: parsed.reason });
      }
    });
    ws.on("close", () => log(`client disconnected (${wss.clients.size} total)`));
    ws.on("error", (err) => log(`client error: ${err.message}`));
  });

  // setInterval drifts a little; that's fine because tick() uses the real
  // elapsed time, so robots move at the right speed regardless.
  const loop = setInterval(() => {
    const { updates, alerts } = tick(sim, Date.now());
    // Serialise once per tick, not once per client.
    const delta =
      updates.length > 0
        ? JSON.stringify({ type: "delta", t: sim.now, updates } satisfies ServerMessage)
        : null;
    const alertJson = alerts.map((a) => JSON.stringify(a satisfies ServerMessage));

    for (const ws of wss.clients) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (ws.bufferedAmount > MAX_BUFFERED_BYTES || chaos?.disconnect(tickMs)) {
        ws.terminate();
        continue;
      }
      if (delta && !chaos?.dropDelta()) send(ws, delta);
      for (const json of alertJson) send(ws, json);
    }
  }, tickMs);

  const address = wss.address();
  const port = address !== null && typeof address === "object" ? address.port : options.port;
  log(
    `listening on ws://localhost:${port} with ${robotCount} robots${chaos ? " (CHAOS mode)" : ""}`,
  );

  return {
    port,
    clientCount: () => wss.clients.size,
    close: () => {
      clearInterval(loop);
      for (const timer of timers) clearTimeout(timer);
      for (const ws of wss.clients) ws.terminate();
      return new Promise((resolve) => wss.close(() => resolve()));
    },
  };
}

function rawToString(data: WebSocket.RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString("utf8");
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString("utf8");
  return data.toString("utf8");
}
