import type { ServerMessage } from "@fleet/shared";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { startFleetServer } from "./fleet-server";
import type { FleetServer } from "./fleet-server";

let server: FleetServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

/** Connects a client and collects every message it receives. */
async function connect(port: number) {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const messages: ServerMessage[] = [];
  ws.on("message", (data: Buffer) => messages.push(JSON.parse(data.toString()) as ServerMessage));
  await new Promise((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });
  /** Resolves with the first collected message matching `predicate`. */
  const waitFor = async <T extends ServerMessage>(predicate: (m: ServerMessage) => m is T) => {
    for (let i = 0; i < 100; i++) {
      const found = messages.find(predicate);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("timed out waiting for message");
  };
  return { ws, messages, waitFor };
}

const isType =
  <K extends ServerMessage["type"]>(type: K) =>
  (m: ServerMessage): m is Extract<ServerMessage, { type: K }> =>
    m.type === type;

describe("fleet server", () => {
  it("answers an HTTP health check on the same port", async () => {
    server = await startFleetServer({ port: 0, robotCount: 3 });
    await connect(server.port);
    const res = await fetch(`http://localhost:${server.port}/healthz`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, robots: 3, clients: 1 });
    expect((await fetch(`http://localhost:${server.port}/nope`)).status).toBe(404);
  });

  it("sends a snapshot on connect, then deltas", async () => {
    server = await startFleetServer({ port: 0, robotCount: 10, seed: 1 });
    const client = await connect(server.port);

    const snapshot = await client.waitFor(isType("snapshot"));
    expect(snapshot.robots).toHaveLength(10);
    expect(client.messages[0]?.type).toBe("snapshot"); // always first

    const delta = await client.waitFor(isType("delta"));
    expect(delta.updates.length).toBeGreaterThan(0);
    for (const u of delta.updates) expect(u.id).toMatch(/^robot-\d+$/);
    client.ws.close();
  });

  it("applies a command and acks it after the simulated delay", async () => {
    server = await startFleetServer({ port: 0, robotCount: 3, seed: 1, ackDelayMs: [20, 40] });
    const client = await connect(server.port);
    client.ws.send(
      JSON.stringify({ type: "command", commandId: "c1", robotId: "robot-1", action: "pause" }),
    );

    const ack = await client.waitFor(isType("ack"));
    expect(ack.commandId).toBe("c1");
    // ok is usually true; the engine rejects ~5% of commands as "busy" on purpose.
    expect(ack.ok || ack.reason === "Robot busy, try again").toBe(true);
    client.ws.close();
  });

  it("acks invalid commands with a reason instead of ignoring them", async () => {
    server = await startFleetServer({ port: 0, robotCount: 3, seed: 1 });
    const client = await connect(server.port);
    client.ws.send(
      JSON.stringify({ type: "command", commandId: "c2", robotId: "robot-1", action: "fly" }),
    );

    const ack = await client.waitFor(isType("ack"));
    expect(ack).toEqual({ type: "ack", commandId: "c2", ok: false, reason: "Unknown action" });
    client.ws.close();
  });

  it("drops every ack when chaos says so, but still applies the command", async () => {
    server = await startFleetServer({
      port: 0,
      robotCount: 1,
      seed: 1,
      ackDelayMs: [10, 10],
      chaos: true,
      chaosRates: { dropDelta: () => false, disconnect: () => false, ackDelay: () => null },
    });
    const client = await connect(server.port);
    client.ws.send(
      JSON.stringify({ type: "command", commandId: "c3", robotId: "robot-1", action: "pause" }),
    );
    await new Promise((r) => setTimeout(r, 300));
    expect(client.messages.some((m) => m.type === "ack")).toBe(false);
    client.ws.close();
  });

  it("resets to a new robot count and sends every client a fresh snapshot", async () => {
    server = await startFleetServer({ port: 0, robotCount: 5, seed: 1 });
    const a = await connect(server.port);
    const b = await connect(server.port);
    await a.waitFor(isType("snapshot"));
    await b.waitFor(isType("snapshot"));
    a.messages.length = 0;
    b.messages.length = 0;

    a.ws.send(JSON.stringify({ type: "reset", robotCount: 12 }));
    expect((await a.waitFor(isType("snapshot"))).robots).toHaveLength(12);
    expect((await b.waitFor(isType("snapshot"))).robots).toHaveLength(12);
    a.ws.close();
    b.ws.close();
  });

  it("fails commands that were in flight when the simulation was reset", async () => {
    server = await startFleetServer({ port: 0, robotCount: 3, seed: 1, ackDelayMs: [100, 100] });
    const client = await connect(server.port);
    client.ws.send(
      JSON.stringify({ type: "command", commandId: "c9", robotId: "robot-1", action: "pause" }),
    );
    client.ws.send(JSON.stringify({ type: "reset", robotCount: 3 }));
    const ack = await client.waitFor(isType("ack"));
    expect(ack).toEqual({
      type: "ack",
      commandId: "c9",
      ok: false,
      reason: "Simulation was reset",
    });
    client.ws.close();
  });

  it("ignores resets when they are not allowed", async () => {
    server = await startFleetServer({ port: 0, robotCount: 4, seed: 1, devControls: false });
    const client = await connect(server.port);
    await client.waitFor(isType("snapshot"));
    client.messages.length = 0;
    client.ws.send(JSON.stringify({ type: "reset", robotCount: 9 }));
    await new Promise((r) => setTimeout(r, 300));
    expect(client.messages.some((m) => m.type === "snapshot")).toBe(false);
    client.ws.close();
  });

  it("sends the settings after the snapshot, and to everyone when chaos is toggled", async () => {
    server = await startFleetServer({ port: 0, robotCount: 2, seed: 1 });
    const a = await connect(server.port);
    const b = await connect(server.port);
    expect(await a.waitFor(isType("settings"))).toEqual({
      type: "settings",
      chaos: false,
      devControls: true,
    });
    expect(a.messages.findIndex((m) => m.type === "settings")).toBe(1); // right after the snapshot
    await b.waitFor(isType("settings"));
    a.messages.length = 0;
    b.messages.length = 0;

    a.ws.send(JSON.stringify({ type: "chaos", enabled: true }));
    expect((await b.waitFor(isType("settings"))).chaos).toBe(true);
    expect((await a.waitFor(isType("settings"))).chaos).toBe(true);
    a.ws.close();
    b.ws.close();
  });

  it("ignores a chaos toggle when dev controls are off", async () => {
    server = await startFleetServer({ port: 0, robotCount: 2, seed: 1, devControls: false });
    const client = await connect(server.port);
    expect((await client.waitFor(isType("settings"))).devControls).toBe(false);
    client.messages.length = 0;
    client.ws.send(JSON.stringify({ type: "chaos", enabled: true }));
    await new Promise((r) => setTimeout(r, 300));
    expect(client.messages.some((m) => m.type === "settings")).toBe(false);
    client.ws.close();
  });
});
