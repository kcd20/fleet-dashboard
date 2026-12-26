import type { AckMessage, CommandMessage } from "@fleet/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import type { FleetSource } from "../fleet-source/types";
import type { CommandState } from "./command-store";
import { applyAck, expire, MAX_TRACKED_COMMANDS, trackSent } from "./commands";
import type { TrackedCommand } from "./commands";
import { connectCommands } from "./connect-commands";

const pending = (id: string): TrackedCommand => ({
  id,
  robotId: "r1",
  action: "dock",
  status: "pending",
  sentAt: 0,
});
const ack = (commandId: string, ok: boolean, reason?: string): AckMessage =>
  reason === undefined ? { type: "ack", commandId, ok } : { type: "ack", commandId, ok, reason };

describe("command lifecycle", () => {
  it("confirms or fails a pending command from its ack", () => {
    const list = [pending("a"), pending("b")];
    const next = applyAck(
      applyAck(list, ack("a", true), 300),
      ack("b", false, "No free dock"),
      400,
    );
    expect(next[0]).toMatchObject({ status: "confirmed", settledAt: 300, late: false });
    expect(next[1]).toMatchObject({ status: "failed", reason: "No free dock" });
  });

  it("times out a pending command but lets a late ack settle it", () => {
    const timedOut = expire([pending("a")], "a", 5000);
    expect(timedOut[0]?.status).toBe("timedout");
    expect(applyAck(timedOut, ack("a", true), 6000)[0]).toMatchObject({
      status: "confirmed",
      late: true,
    });
  });

  it("ignores acks for unknown or already settled commands", () => {
    const list = applyAck([pending("a")], ack("a", true), 100);
    expect(applyAck(list, ack("a", false), 200)).toBe(list);
    expect(applyAck(list, ack("zzz", true), 200)).toBe(list);
    expect(expire(list, "a", 9000)).toBe(list);
  });

  it("keeps only the newest commands", () => {
    let list: TrackedCommand[] = [];
    for (let i = 0; i <= MAX_TRACKED_COMMANDS; i++) list = trackSent(list, pending(`c${i}`));
    expect(list).toHaveLength(MAX_TRACKED_COMMANDS);
    expect(list[0]?.id).toBe(`c${MAX_TRACKED_COMMANDS}`);
  });
});

/** Just enough FleetSource to send commands and push acks. */
function fakeSource(connected = true) {
  let onAck: ((ack: AckMessage) => void) | null = null;
  const sent: CommandMessage[] = [];
  const noop = () => () => {};
  const source: FleetSource = {
    connect: () => {},
    disconnect: () => {},
    onSnapshot: noop,
    onDelta: noop,
    onAlert: noop,
    onStatus: noop,
    onAck: (listener) => {
      onAck = listener;
      return () => {
        onAck = null;
      };
    },
    onSettings: noop,
    onMode: noop,
    reset: () => false,
    setChaos: () => false,
    sendCommand: (command) => {
      if (connected) sent.push(command);
      return connected;
    },
  };
  return { source, sent, ack: (a: AckMessage) => onAck?.(a), hasListener: () => onAck !== null };
}

describe("connectCommands", () => {
  let ids = 0;
  const newStore = () =>
    createStore<CommandState>()(() => ({ commands: [], send: null, pickingFor: null }));
  const options = { timeoutMs: 5000, now: () => Date.now(), newId: () => `cmd-${++ids}` };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sends a command and confirms it when the ack arrives", () => {
    const fake = fakeSource();
    const store = newStore();
    connectCommands(fake.source, store, options);
    store.getState().send?.("r1", "goto", { x: 10, y: 5 });

    const [message] = fake.sent;
    expect(message).toMatchObject({
      type: "command",
      robotId: "r1",
      action: "goto",
      target: { x: 10, y: 5 },
    });
    expect(store.getState().commands[0]?.status).toBe("pending");

    fake.ack(ack(message?.commandId ?? "", true));
    expect(store.getState().commands[0]?.status).toBe("confirmed");
  });

  it("times out after 5 s without an ack", () => {
    const fake = fakeSource();
    const store = newStore();
    connectCommands(fake.source, store, options);
    store.getState().send?.("r1", "pause");
    vi.advanceTimersByTime(4999);
    expect(store.getState().commands[0]?.status).toBe("pending");
    vi.advanceTimersByTime(1);
    expect(store.getState().commands[0]?.status).toBe("timedout");
  });

  it("fails straight away when there is no connection", () => {
    const fake = fakeSource(false);
    const store = newStore();
    connectCommands(fake.source, store, options);
    store.getState().send?.("r1", "dock");
    expect(store.getState().commands[0]).toMatchObject({
      status: "failed",
      reason: "Not connected",
    });
  });

  it("cleans up: no sender, no ack listener, no pending timeouts", () => {
    const fake = fakeSource();
    const store = newStore();
    const disconnect = connectCommands(fake.source, store, options);
    store.getState().send?.("r1", "pause");
    disconnect();
    vi.advanceTimersByTime(10_000);
    expect(store.getState().send).toBeNull();
    expect(fake.hasListener()).toBe(false);
    expect(store.getState().commands[0]?.status).toBe("pending");
  });
});
