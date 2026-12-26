import type { ConnectionStatus } from "../types";
import { describe, expect, it, vi } from "vitest";
import { LocalFleetSource } from "./local-fleet-source";
import type { WorkerLike } from "./local-fleet-source";
import type { FromWorker, ToWorker } from "./protocol";

class FakeWorker implements WorkerLike {
  onmessage: WorkerLike["onmessage"] = null;
  received: ToWorker[] = [];
  terminated = false;
  postMessage(message: ToWorker) {
    this.received.push(message);
  }
  terminate() {
    this.terminated = true;
  }
  emit(data: FromWorker) {
    this.onmessage?.(new MessageEvent("message", { data }));
  }
}

function setup() {
  const workers: FakeWorker[] = [];
  const source = new LocalFleetSource({
    robotCount: 50,
    seed: 7,
    createWorker: () => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    },
  });
  const statuses: ConnectionStatus[] = [];
  source.onStatus((s) => statuses.push(s));
  const worker = () => {
    const w = workers.at(-1);
    if (!w) throw new Error("no worker");
    return w;
  };
  return { source, workers, worker, statuses };
}

describe("LocalFleetSource", () => {
  it("starts a worker and goes connecting → live when the link comes up", () => {
    const t = setup();
    t.source.connect();
    expect(t.worker().received).toEqual([{ kind: "start", robotCount: 50, seed: 7 }]);
    t.worker().emit({ kind: "link", up: true });
    expect(t.statuses).toEqual(["connecting", "live"]);
  });

  it("forwards server messages to the matching listeners", () => {
    const t = setup();
    const snapshots = vi.fn();
    const settings = vi.fn();
    t.source.onSnapshot(snapshots);
    t.source.onSettings(settings);
    t.source.connect();
    t.worker().emit({ kind: "server", message: { type: "snapshot", robots: [] } });
    t.worker().emit({
      kind: "server",
      message: { type: "settings", chaos: false, devControls: true },
    });
    expect(snapshots).toHaveBeenCalledWith([]);
    expect(settings).toHaveBeenCalledWith({ type: "settings", chaos: false, devControls: true });
  });

  it("sends client messages only while live", () => {
    const t = setup();
    const cmd = { type: "command", commandId: "c1", robotId: "r1", action: "dock" } as const;
    t.source.connect();
    expect(t.source.sendCommand(cmd)).toBe(false);
    t.worker().emit({ kind: "link", up: true });
    expect(t.source.sendCommand(cmd)).toBe(true);
    expect(t.source.setChaos(true)).toBe(true);
    expect(t.worker().received.slice(1)).toEqual([
      { kind: "client", message: cmd },
      { kind: "client", message: { type: "chaos", enabled: true } },
    ]);
  });

  it("shows a simulated drop as reconnecting", () => {
    const t = setup();
    t.source.connect();
    t.worker().emit({ kind: "link", up: true });
    t.worker().emit({ kind: "link", up: false });
    expect(t.statuses.at(-1)).toBe("reconnecting");
  });

  it("terminates the worker on disconnect and ignores anything it sent after", () => {
    const t = setup();
    const snapshots = vi.fn();
    t.source.onSnapshot(snapshots);
    t.source.connect();
    const old = t.worker();
    const handler = old.onmessage;
    t.source.disconnect();
    expect(old.terminated).toBe(true);
    expect(t.statuses.at(-1)).toBe("offline");
    handler?.(
      new MessageEvent("message", {
        data: { kind: "server", message: { type: "snapshot", robots: [] } },
      }),
    );
    expect(snapshots).not.toHaveBeenCalled();
  });
});
