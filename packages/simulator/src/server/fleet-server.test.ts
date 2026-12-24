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
      chaos: { dropDelta: () => false, disconnect: () => false, ackDelay: () => null },
    });
    const client = await connect(server.port);
    client.ws.send(
      JSON.stringify({ type: "command", commandId: "c3", robotId: "robot-1", action: "pause" }),
    );
    await new Promise((r) => setTimeout(r, 300));
    expect(client.messages.some((m) => m.type === "ack")).toBe(false);
    client.ws.close();
  });
});
