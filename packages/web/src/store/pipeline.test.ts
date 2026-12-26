import type { RobotState, ServerMessage } from "@fleet/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand";
import { WebSocketFleetSource } from "../fleet-source/websocket-fleet-source";
import { fakeFrames } from "../test/fake-frames";
import { FakeSocket } from "../test/fake-socket";
import type { CommandState } from "./command-store";
import { connectCommands } from "./connect-commands";
import { connectFleet } from "./connect-fleet";
import { initialFleetState } from "./fleet-store";
import type { FleetState } from "./fleet-store";
import { isStale } from "./stale";

// Integration tests: raw server JSON in, store state out, through the real
// WebSocketFleetSource, frame buffer and update functions. Only the socket
// and requestAnimationFrame are faked.

const SERVER_START = 1_000_000;

const robot = (id: string, lastSeen = SERVER_START): RobotState => ({
  id,
  name: id.toUpperCase(),
  x: 1,
  y: 1,
  heading: 0,
  battery: 80,
  speed: 1,
  status: "moving",
  task: "Deliver to Bay 1",
  lastSeen,
});

function setup() {
  const sockets: FakeSocket[] = [];
  const source = new WebSocketFleetSource("ws://test", {
    createSocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
  });
  const frames = fakeFrames();
  const fleet = createStore<FleetState>()(() => initialFleetState);
  const commands = createStore<CommandState>()(() => ({
    commands: [],
    send: null,
    pickingFor: null,
  }));
  const disconnectFleet = connectFleet(source, fleet, frames.scheduler);
  let ids = 0;
  const disconnectCommands = connectCommands(source, commands, { newId: () => `c${++ids}` });

  const socket = () => {
    const s = sockets.at(-1);
    if (!s) throw new Error("no socket");
    return s;
  };
  const server = (message: ServerMessage) => socket().message(message);
  const cleanup = () => {
    disconnectCommands();
    disconnectFleet();
  };
  return { source, sockets, socket, server, frames, fleet, commands, cleanup };
}

beforeEach(() => {
  vi.useFakeTimers();
  // The browser clock runs 2 s ahead of the server's, to prove staleness uses server time.
  vi.setSystemTime(SERVER_START + 2000);
});
afterEach(() => vi.useRealTimers());

describe("message pipeline", () => {
  it("turns raw server messages into store state, once per frame", () => {
    const t = setup();
    t.socket().open();
    expect(t.fleet.getState().connection).toBe("live");

    t.server({ type: "snapshot", robots: [robot("a"), robot("b")] });
    t.server({ type: "settings", chaos: true, devControls: true });
    for (let i = 1; i <= 3; i++) {
      t.server({ type: "delta", t: SERVER_START + i * 100, updates: [{ id: "a", x: 1 + i }] });
    }
    t.server({
      type: "alert",
      id: "al-1",
      robotId: "b",
      level: "critical",
      message: "B is stuck",
      t: SERVER_START,
    });

    // Rare messages go straight in; robot data waits for the frame.
    expect(t.fleet.getState().settings).toEqual({ chaos: true, devControls: true });
    expect(t.fleet.getState().robots.size).toBe(0);

    t.frames.frame();
    const state = t.fleet.getState();
    expect(state.robots.get("a")?.x).toBe(4); // three deltas merged, last one wins
    expect(state.robots.get("b")).toEqual(robot("b"));
    expect(state.alerts.map((a) => a.id)).toEqual(["al-1"]);
    expect(state.clockOffset).toBe(2000 - 300); // browser time minus the latest delta's server time
    t.cleanup();
  });

  it("keeps unchanged robots as the same objects, so memoised rows skip rendering", () => {
    const t = setup();
    t.socket().open();
    t.server({ type: "snapshot", robots: [robot("a"), robot("b")] });
    t.frames.frame();
    const before = t.fleet.getState().robots;

    t.server({ type: "delta", t: SERVER_START + 100, updates: [{ id: "a", battery: 79 }] });
    t.frames.frame();
    const after = t.fleet.getState().robots;
    expect(after).not.toBe(before);
    expect(after.get("a")).not.toBe(before.get("a"));
    expect(after.get("b")).toBe(before.get("b"));
    t.cleanup();
  });

  it("marks a robot stale after 3 s of silence, measured in server time", () => {
    const t = setup();
    t.socket().open();
    t.server({ type: "snapshot", robots: [robot("quiet"), robot("chatty")] });

    // Over 4 s, only "chatty" keeps reporting.
    for (let i = 1; i <= 4; i++) {
      vi.advanceTimersByTime(1000);
      const now = SERVER_START + i * 1000;
      t.server({ type: "delta", t: now, updates: [{ id: "chatty", lastSeen: now }] });
    }
    t.frames.frame();

    const { robots, clockOffset } = t.fleet.getState();
    const quiet = robots.get("quiet");
    const chatty = robots.get("chatty");
    if (!quiet || !chatty) throw new Error("missing robots");
    expect(isStale(quiet, clockOffset, Date.now())).toBe(true);
    expect(isStale(chatty, clockOffset, Date.now())).toBe(false);
    t.cleanup();
  });

  it("replaces the fleet with the new snapshot after a reconnect", () => {
    const t = setup();
    t.socket().open();
    t.server({ type: "snapshot", robots: [robot("a"), robot("b")] });
    t.frames.frame();

    t.socket().drop();
    expect(t.fleet.getState().connection).toBe("reconnecting");
    vi.advanceTimersByTime(1000); // first backoff is at most 500 ms
    expect(t.sockets).toHaveLength(2);

    t.socket().open();
    t.server({ type: "snapshot", robots: [robot("c")] });
    t.frames.frame();
    expect(t.fleet.getState().connection).toBe("live");
    expect([...t.fleet.getState().robots.keys()]).toEqual(["c"]);
    t.cleanup();
  });
});

describe("command round trip", () => {
  it("sends the command JSON and settles it from the server's ack", () => {
    const t = setup();
    t.socket().open();
    t.commands.getState().send?.("a", "dock");

    expect(JSON.parse(t.socket().sent[0] ?? "")).toEqual({
      type: "command",
      commandId: "c1",
      robotId: "a",
      action: "dock",
    });
    expect(t.commands.getState().commands[0]?.status).toBe("pending");

    t.server({ type: "ack", commandId: "c1", ok: true });
    expect(t.commands.getState().commands[0]?.status).toBe("confirmed");
    t.cleanup();
  });

  it("times out after 5 s, then accepts a late ack as the real outcome", () => {
    const t = setup();
    t.socket().open();
    t.commands.getState().send?.("a", "pause");

    vi.advanceTimersByTime(5000);
    expect(t.commands.getState().commands[0]?.status).toBe("timedout");

    t.server({ type: "ack", commandId: "c1", ok: false, reason: "Robot is charging" });
    expect(t.commands.getState().commands[0]).toMatchObject({
      status: "failed",
      reason: "Robot is charging",
      late: true,
    });
    t.cleanup();
  });

  it("fails at once instead of sending while reconnecting", () => {
    const t = setup();
    t.socket().open();
    t.socket().drop();
    t.commands.getState().send?.("a", "resume");
    expect(t.commands.getState().commands[0]).toMatchObject({
      status: "failed",
      reason: "Not connected",
    });
    t.cleanup();
  });
});
