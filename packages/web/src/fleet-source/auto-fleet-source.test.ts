import type { CommandMessage } from "@fleet/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AutoFleetSource } from "./auto-fleet-source";
import { FleetSourceBase } from "./source-base";
import type { ConnectionStatus, SourceMode } from "./types";

/** A source the test drives by hand. */
class FakeSource extends FleetSourceBase {
  connected = false;
  sent: unknown[] = [];
  connect() {
    this.connected = true;
    this.setStatus("connecting");
  }
  disconnect() {
    this.connected = false;
    this.setStatus("offline");
  }
  go(status: ConnectionStatus) {
    this.setStatus(status);
  }
  snapshot() {
    this.dispatch({ type: "snapshot", robots: [] });
  }
  protected send(message: unknown) {
    if (this.currentStatus !== "live") return false;
    this.sent.push(message);
    return true;
  }
}

function setup() {
  const server = new FakeSource();
  const demos: FakeSource[] = [];
  const source = new AutoFleetSource(
    server,
    () => {
      const demo = new FakeSource();
      demos.push(demo);
      return demo;
    },
    5000,
  );
  const statuses: ConnectionStatus[] = [];
  const modes: SourceMode[] = [];
  const snapshots = vi.fn();
  source.onStatus((s) => statuses.push(s));
  source.onMode((m) => modes.push(m));
  source.onSnapshot(snapshots);
  return { server, demos, source, statuses, modes, snapshots };
}

const cmd: CommandMessage = { type: "command", commandId: "c1", robotId: "r1", action: "dock" };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("AutoFleetSource", () => {
  it("uses the server when it goes live in time, and never falls back after that", () => {
    const t = setup();
    t.source.connect();
    t.server.go("live");
    t.server.snapshot();
    vi.advanceTimersByTime(10_000);
    t.server.go("reconnecting");
    t.server.go("offline");
    expect(t.demos).toHaveLength(0);
    expect(t.modes).toEqual([{ kind: "server" }]);
    expect(t.statuses).toEqual(["connecting", "live", "reconnecting", "offline"]);
    expect(t.snapshots).toHaveBeenCalledTimes(1);
  });

  it("falls back to demo mode if the server isn't live within 5 s", () => {
    const t = setup();
    t.source.connect();
    vi.advanceTimersByTime(4999);
    expect(t.demos).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(t.demos[0]?.connected).toBe(true);
    expect(t.modes.at(-1)).toEqual({ kind: "demo", reason: "unreachable", serverAvailable: false });
  });

  it("falls back as soon as the server reports offline", () => {
    const t = setup();
    t.source.connect();
    t.server.go("offline");
    expect(t.demos).toHaveLength(1);
  });

  it("uses only the demo's data and commands after falling back", () => {
    const t = setup();
    t.source.connect();
    t.server.go("offline");
    const demo = t.demos[0];
    if (!demo) throw new Error("no demo");
    demo.go("live");
    t.server.snapshot(); // ignored
    demo.snapshot();
    expect(t.snapshots).toHaveBeenCalledTimes(1);
    expect(t.source.sendCommand(cmd)).toBe(true);
    expect(demo.sent).toEqual([cmd]);
    expect(t.statuses.at(-1)).toBe("live");
  });

  it("notices when the server comes back, closes it, and reports it as available", () => {
    const t = setup();
    t.source.connect();
    t.server.go("offline");
    t.demos[0]?.go("live");
    t.server.go("live"); // its retries finally got through
    expect(t.server.connected).toBe(false);
    expect(t.modes.at(-1)).toEqual({ kind: "demo", reason: "unreachable", serverAvailable: true });
    expect(t.statuses.at(-1)).toBe("live"); // still showing the demo's status
  });

  it("disconnects everything and can connect again", () => {
    const t = setup();
    t.source.connect();
    t.server.go("offline");
    const demo = t.demos[0];
    t.source.disconnect();
    expect(demo?.connected).toBe(false);
    expect(t.server.connected).toBe(false);
    expect(t.statuses.at(-1)).toBe("offline");
    vi.advanceTimersByTime(10_000);
    expect(t.demos).toHaveLength(1); // no stray fallback timer

    t.source.connect();
    expect(t.server.connected).toBe(true);
    expect(t.modes.at(-1)).toEqual({ kind: "server" });
  });
});
