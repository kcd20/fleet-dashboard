import type { RobotState } from "@fleet/shared";
import { describe, expect, it, vi } from "vitest";
import { createStore } from "zustand";
import type { FleetSource } from "../fleet-source/types";
import { connectFleet } from "./connect-fleet";
import { initialFleetState } from "./fleet-store";
import type { FleetState } from "./fleet-store";
import { createFrameBuffer } from "./frame-buffer";
import type { FrameScheduler } from "./frame-buffer";
import type { PendingBatch } from "./updates";

/** A manual stand-in for requestAnimationFrame: frames only happen when the test says so. */
function fakeFrames() {
  const callbacks = new Map<number, () => void>();
  let next = 1;
  const scheduler: FrameScheduler = {
    request: (cb) => {
      callbacks.set(next, cb);
      return next++;
    },
    cancel: (handle) => callbacks.delete(handle),
  };
  const frame = () => {
    const due = [...callbacks.values()];
    callbacks.clear();
    for (const cb of due) cb();
  };
  return { scheduler, frame, pending: () => callbacks.size };
}

const robot = (id: string): RobotState => ({
  id,
  name: id,
  x: 0,
  y: 0,
  heading: 0,
  battery: 100,
  speed: 0,
  status: "idle",
  task: "Idle",
  lastSeen: 0,
});

describe("createFrameBuffer", () => {
  it("flushes once per frame, however many messages arrived", () => {
    const frames = fakeFrames();
    const flushes: PendingBatch[] = [];
    const buffer = createFrameBuffer((b) => flushes.push(b), frames.scheduler);

    for (let i = 0; i < 10; i++) buffer.pushDelta({ t: 1000, updates: [{ id: "a", x: i }] }, 1050);
    expect(flushes).toHaveLength(0);
    expect(frames.pending()).toBe(1); // one frame requested, not ten

    frames.frame();
    expect(flushes).toHaveLength(1);
    expect(flushes[0]?.updates.get("a")).toEqual({ id: "a", x: 9 });
    expect(flushes[0]?.clockOffset).toBe(50);
  });

  it("drops queued updates when a snapshot arrives", () => {
    const frames = fakeFrames();
    const flush = vi.fn();
    const buffer = createFrameBuffer(flush, frames.scheduler);
    buffer.pushDelta({ t: 0, updates: [{ id: "a", x: 1 }] });
    buffer.pushSnapshot([robot("a")]);
    frames.frame();
    expect(flush).toHaveBeenCalledWith(
      expect.objectContaining({ snapshot: [robot("a")], updates: new Map() }),
    );
  });

  it("cancels the pending frame on dispose", () => {
    const frames = fakeFrames();
    const flush = vi.fn();
    const buffer = createFrameBuffer(flush, frames.scheduler);
    buffer.pushAlert({ type: "alert", id: "1", robotId: "a", level: "warn", message: "", t: 0 });
    buffer.dispose();
    frames.frame();
    expect(flush).not.toHaveBeenCalled();
  });
});

describe("connectFleet", () => {
  it("routes source events through the frame buffer into the store", () => {
    const frames = fakeFrames();
    const store = createStore<FleetState>()(() => initialFleetState);
    const listeners: Record<string, (value: never) => void> = {};
    const on = (name: string) => (l: (value: never) => void) => {
      listeners[name] = l;
      return () => delete listeners[name];
    };
    const connect = vi.fn();
    const disconnect = vi.fn(() => emit("status", "offline"));
    const source: FleetSource = {
      connect,
      disconnect,
      onSnapshot: on("snapshot"),
      onDelta: on("delta"),
      onAlert: on("alert"),
      onAck: on("ack"),
      onSettings: on("settings"),
      onStatus: on("status"),
      sendCommand: () => false,
      reset: () => false,
      setChaos: () => false,
    };
    const emit = (name: string, value: unknown) => listeners[name]?.(value as never);

    const cleanup = connectFleet(source, store, frames.scheduler);
    expect(connect).toHaveBeenCalled();

    emit("status", "live");
    expect(store.getState().connection).toBe("live"); // status goes straight in

    emit("snapshot", [robot("a")]);
    emit("delta", { t: 0, updates: [{ id: "a", battery: 42 }] });
    expect(store.getState().robots.size).toBe(0); // nothing until the frame
    frames.frame();
    expect(store.getState().robots.get("a")?.battery).toBe(42);

    cleanup();
    expect(disconnect).toHaveBeenCalled();
    expect(store.getState().connection).toBe("offline");
    expect(Object.keys(listeners)).toEqual([]);
  });
});
