import type { AckMessage, ClientMessage, CommandMessage } from "@fleet/shared";
import { createChaos } from "@fleet/simulator/chaos";
import type { Chaos } from "@fleet/simulator/chaos";
import { applyCommand, createSimulation, getSnapshot, tick } from "@fleet/simulator/engine";
import type { FromWorker } from "./protocol";

export interface LocalHostOptions {
  robotCount: number;
  seed?: number;
  tickMs?: number;
  /** Simulated command latency, like the server's. */
  ackDelayMs?: readonly [number, number];
  /** How long a chaos "disconnect" lasts before the link comes back. */
  reconnectMs?: number;
  chaosRates?: Chaos;
  random?: () => number;
}

export interface LocalHost {
  receive(message: ClientMessage): void;
  stop(): void;
}

/**
 * The in-browser stand-in for the WebSocket server, for a single client.
 * The simulation itself is the shared engine; this file only does what the
 * server's network layer does: tick at 10 Hz, delay acks, handle resets and
 * chaos. Runs inside the worker, but has no worker APIs so it can be tested
 * directly.
 */
export function createLocalHost(
  post: (message: FromWorker) => void,
  {
    robotCount,
    seed,
    tickMs = 100,
    ackDelayMs = [200, 800],
    reconnectMs = 400,
    chaosRates = createChaos(),
    random = Math.random,
  }: LocalHostOptions,
): LocalHost {
  const newSimulation = (count: number) =>
    createSimulation(seed === undefined ? { robotCount: count } : { robotCount: count, seed });
  let sim = newSimulation(robotCount);
  let generation = 0;
  let chaosOn = false;
  /** While a simulated disconnect lasts, nothing reaches the client. */
  let linkUp = true;
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const later = (ms: number, fn: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  };
  const send = (message: FromWorker & { kind: "server" }) => {
    if (linkUp) post(message);
  };
  const sendSnapshot = () =>
    send({ kind: "server", message: { type: "snapshot", robots: getSnapshot(sim) } });
  const sendSettings = () =>
    send({ kind: "server", message: { type: "settings", chaos: chaosOn, devControls: true } });

  // Same order as the server: snapshot, then settings.
  post({ kind: "link", up: true });
  sendSnapshot();
  sendSettings();

  const dropLink = () => {
    linkUp = false;
    post({ kind: "link", up: false });
    later(reconnectMs, () => {
      linkUp = true;
      post({ kind: "link", up: true });
      sendSnapshot();
      sendSettings();
    });
  };

  const loop = setInterval(() => {
    const { updates, alerts } = tick(sim, Date.now());
    const chaos = chaosOn ? chaosRates : null;
    if (!linkUp) return;
    if (chaos?.disconnect(tickMs)) {
      dropLink();
      return;
    }
    if (updates.length > 0 && !chaos?.dropDelta()) {
      send({ kind: "server", message: { type: "delta", t: sim.now, updates } });
    }
    for (const alert of alerts) send({ kind: "server", message: alert });
  }, tickMs);

  const handleCommand = (command: CommandMessage) => {
    const delay = ackDelayMs[0] + random() * (ackDelayMs[1] - ackDelayMs[0]);
    const sentIn = generation;
    later(delay, () => {
      const result =
        sentIn === generation
          ? applyCommand(sim, command)
          : { ok: false as const, reason: "Simulation was reset" };
      const ack: AckMessage = result.ok
        ? { type: "ack", commandId: command.commandId, ok: true }
        : { type: "ack", commandId: command.commandId, ok: false, reason: result.reason };
      // null means "drop it": the command still happened, only the ack is lost.
      const extra = chaosOn ? chaosRates.ackDelay() : 0;
      if (extra === null) return;
      if (extra === 0) send({ kind: "server", message: ack });
      else later(extra, () => send({ kind: "server", message: ack }));
    });
  };

  return {
    receive(message) {
      if (!linkUp) return; // the "connection" is down; the message is lost
      switch (message.type) {
        case "command":
          handleCommand(message);
          break;
        case "reset":
          // Same bounds the server enforces.
          sim = newSimulation(Math.min(Math.max(1, Math.round(message.robotCount)), 5000));
          generation++;
          sendSnapshot();
          break;
        case "chaos":
          chaosOn = message.enabled;
          sendSettings();
          break;
      }
    },
    stop() {
      clearInterval(loop);
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    },
  };
}
