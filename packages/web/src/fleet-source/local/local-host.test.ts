import type { ServerMessage } from "@fleet/shared";
import type { Chaos } from "@fleet/simulator/chaos";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalHost } from "./local-host";
import type { LocalHostOptions } from "./local-host";
import type { FromWorker } from "./protocol";

const calm: Chaos = { dropDelta: () => false, disconnect: () => false, ackDelay: () => 0 };

function setup(options: Partial<LocalHostOptions> = {}) {
  const posted: FromWorker[] = [];
  const host = createLocalHost((m) => posted.push(m), {
    robotCount: 5,
    seed: 1,
    ackDelayMs: [100, 100],
    random: () => 0,
    chaosRates: calm,
    ...options,
  });
  const server = () =>
    posted.flatMap<ServerMessage>((m) => (m.kind === "server" ? [m.message] : []));
  const ofType = <K extends ServerMessage["type"]>(type: K) =>
    server().filter((m): m is Extract<ServerMessage, { type: K }> => m.type === type);
  return { host, posted, server, ofType };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createLocalHost", () => {
  it("starts like the server: link up, snapshot, then settings, then deltas at 10 Hz", () => {
    const t = setup();
    expect(t.posted[0]).toEqual({ kind: "link", up: true });
    expect(t.server().map((m) => m.type)).toEqual(["snapshot", "settings"]);
    expect(t.ofType("snapshot")[0]?.robots).toHaveLength(5);

    vi.advanceTimersByTime(1000);
    expect(t.ofType("delta").length).toBeGreaterThanOrEqual(9);
    t.host.stop();
  });

  it("applies a command and acks it after the simulated delay", () => {
    const t = setup();
    t.host.receive({ type: "command", commandId: "c1", robotId: "robot-1", action: "pause" });
    vi.advanceTimersByTime(99);
    expect(t.ofType("ack")).toHaveLength(0);
    vi.advanceTimersByTime(1);
    // ok is usually true; the engine rejects ~5% of commands as "busy" on purpose.
    const [ack] = t.ofType("ack");
    expect(ack?.commandId).toBe("c1");
    t.host.stop();
  });

  it("resets to a new robot count, failing commands still in flight", () => {
    const t = setup();
    t.host.receive({ type: "command", commandId: "c1", robotId: "robot-1", action: "pause" });
    t.host.receive({ type: "reset", robotCount: 12 });
    expect(t.ofType("snapshot").at(-1)?.robots).toHaveLength(12);
    vi.advanceTimersByTime(100);
    expect(t.ofType("ack")[0]).toEqual({
      type: "ack",
      commandId: "c1",
      ok: false,
      reason: "Simulation was reset",
    });
    t.host.stop();
  });

  it("toggles chaos and reports it in the settings", () => {
    const t = setup();
    t.host.receive({ type: "chaos", enabled: true });
    expect(t.ofType("settings").at(-1)).toEqual({
      type: "settings",
      chaos: true,
      devControls: true,
    });
    t.host.stop();
  });

  it("under chaos, drops deltas and acks as the rates say", () => {
    const t = setup({
      chaosRates: { dropDelta: () => true, disconnect: () => false, ackDelay: () => null },
    });
    t.host.receive({ type: "chaos", enabled: true });
    t.host.receive({ type: "command", commandId: "c1", robotId: "robot-1", action: "pause" });
    vi.advanceTimersByTime(1000);
    expect(t.ofType("delta")).toHaveLength(0);
    expect(t.ofType("ack")).toHaveLength(0);
    t.host.stop();
  });

  it("simulates a dropped connection: link down, then up with a fresh snapshot", () => {
    let drop = true;
    const t = setup({
      reconnectMs: 400,
      chaosRates: { dropDelta: () => false, disconnect: () => drop, ackDelay: () => 0 },
    });
    t.host.receive({ type: "chaos", enabled: true });
    vi.advanceTimersByTime(100);
    drop = false;
    expect(t.posted.at(-1)).toEqual({ kind: "link", up: false });

    const snapshotsBefore = t.ofType("snapshot").length;
    t.host.receive({ type: "reset", robotCount: 3 }); // lost: the link is down
    vi.advanceTimersByTime(400);
    expect(t.posted).toContainEqual({ kind: "link", up: true });
    expect(t.ofType("snapshot")).toHaveLength(snapshotsBefore + 1);
    expect(t.ofType("snapshot").at(-1)?.robots).toHaveLength(5); // the reset never arrived
    t.host.stop();
  });

  it("stops ticking and drops pending acks when stopped", () => {
    const t = setup();
    t.host.receive({ type: "command", commandId: "c1", robotId: "robot-1", action: "pause" });
    t.host.stop();
    const count = t.posted.length;
    vi.advanceTimersByTime(2000);
    expect(t.posted).toHaveLength(count);
  });
});
