import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backoffDelay, BACKOFF } from "./backoff";
import type { ConnectionStatus } from "./types";
import { WebSocketFleetSource } from "./websocket-fleet-source";
import type { SocketLike } from "./websocket-fleet-source";

/** A fake socket the test drives by hand: open(), message(), drop(). */
class FakeSocket implements SocketLike {
  readyState: SocketLike["readyState"] = WebSocket.CONNECTING;
  onopen: SocketLike["onopen"] = null;
  onclose: SocketLike["onclose"] = null;
  onmessage: SocketLike["onmessage"] = null;
  sent: string[] = [];
  closed = false;

  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
  }
  open() {
    this.readyState = WebSocket.OPEN;
    this.onopen?.call(this as unknown as WebSocket, new Event("open"));
  }
  message(data: unknown) {
    this.onmessage?.call(
      this as unknown as WebSocket,
      new MessageEvent("message", { data: JSON.stringify(data) }),
    );
  }
  drop() {
    this.readyState = WebSocket.CLOSED;
    this.onclose?.call(this as unknown as WebSocket, new CloseEvent("close"));
  }
}

function setup() {
  const sockets: FakeSocket[] = [];
  const source = new WebSocketFleetSource("ws://test", {
    createSocket: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
  });
  const statuses: ConnectionStatus[] = [];
  source.onStatus((s) => statuses.push(s));
  const latest = () => {
    const s = sockets.at(-1);
    if (!s) throw new Error("no socket yet");
    return s;
  };
  return { source, sockets, statuses, latest };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("backoffDelay", () => {
  it("doubles each attempt, with jitter, and never exceeds 15 s", () => {
    expect(backoffDelay(0, () => 0)).toBe(250);
    expect(backoffDelay(0, () => 1)).toBe(500);
    expect(backoffDelay(3, () => 1)).toBe(4000);
    expect(backoffDelay(20, () => 1)).toBe(BACKOFF.maxMs);
    expect(backoffDelay(20, () => 0)).toBe(BACKOFF.maxMs / 2);
  });
});

describe("WebSocketFleetSource", () => {
  it("goes connecting → live and forwards each message type", () => {
    const { source, statuses, latest } = setup();
    const snapshots = vi.fn();
    const deltas = vi.fn();
    const alerts = vi.fn();
    const acks = vi.fn();
    source.onSnapshot(snapshots);
    source.onDelta(deltas);
    source.onAlert(alerts);
    source.onAck(acks);

    source.connect();
    latest().open();
    expect(statuses).toEqual(["connecting", "live"]);

    latest().message({ type: "snapshot", robots: [] });
    latest().message({ type: "delta", t: 5, updates: [{ id: "r1", x: 1 }] });
    latest().message({
      type: "alert",
      id: "a1",
      robotId: "r1",
      level: "warn",
      message: "low",
      t: 5,
    });
    latest().message({ type: "ack", commandId: "c1", ok: true });
    expect(snapshots).toHaveBeenCalledWith([]);
    expect(deltas).toHaveBeenCalledWith({ t: 5, updates: [{ id: "r1", x: 1 }] });
    expect(alerts).toHaveBeenCalledOnce();
    expect(acks).toHaveBeenCalledWith({ type: "ack", commandId: "c1", ok: true });
  });

  it("reconnects with backoff after a drop, and reports offline after repeated failures", () => {
    const { source, sockets, statuses, latest } = setup();
    source.connect();
    latest().open();
    latest().drop();
    expect(statuses.at(-1)).toBe("reconnecting");

    for (let i = 0; i < 4; i++) {
      vi.advanceTimersByTime(BACKOFF.maxMs); // longer than any single backoff
      latest().drop(); // the attempt fails
    }
    expect(statuses.at(-1)).toBe("offline");
    expect(sockets).toHaveLength(5); // keeps trying

    vi.advanceTimersByTime(BACKOFF.maxMs);
    latest().open();
    expect(statuses.at(-1)).toBe("live");
  });

  it("treats a silent connection as dead and reconnects", () => {
    const { source, sockets, latest } = setup();
    source.connect();
    latest().open();
    vi.advanceTimersByTime(7000); // no messages for > 5 s
    expect(sockets[0]?.closed).toBe(true);
    vi.advanceTimersByTime(BACKOFF.maxMs);
    expect(sockets).toHaveLength(2);
  });

  it("only sends commands while live", () => {
    const { source, latest } = setup();
    const cmd = { type: "command", commandId: "c1", robotId: "r1", action: "dock" } as const;
    source.connect();
    expect(source.sendCommand(cmd)).toBe(false);
    latest().open();
    expect(source.sendCommand(cmd)).toBe(true);
    expect(latest().sent).toEqual([JSON.stringify(cmd)]);
  });

  it("passes settings on and sends chaos toggles while live", () => {
    const { source, latest } = setup();
    const settings = vi.fn();
    source.onSettings(settings);
    source.connect();
    expect(source.setChaos(true)).toBe(false);
    latest().open();
    latest().message({ type: "settings", chaos: false, devControls: true });
    expect(settings).toHaveBeenCalledWith({ type: "settings", chaos: false, devControls: true });
    expect(source.setChaos(true)).toBe(true);
    expect(latest().sent).toEqual([JSON.stringify({ type: "chaos", enabled: true })]);
  });

  it("sends a reset only while live", () => {
    const { source, latest } = setup();
    source.connect();
    expect(source.reset(200)).toBe(false);
    latest().open();
    expect(source.reset(200)).toBe(true);
    expect(latest().sent).toEqual([JSON.stringify({ type: "reset", robotCount: 200 })]);
  });

  it("closes a still-connecting socket only once it opens, and ignores its messages", () => {
    const { source, sockets, statuses } = setup();
    const snapshots = vi.fn();
    source.onSnapshot(snapshots);
    source.connect();
    source.disconnect(); // e.g. React StrictMode's first unmount
    const first = sockets[0];
    expect(first?.closed).toBe(false); // not closed mid-handshake
    first?.open();
    expect(first?.closed).toBe(true);
    first?.message({ type: "snapshot", robots: [] });
    expect(snapshots).not.toHaveBeenCalled();
    expect(statuses.at(-1)).toBe("offline"); // never reported live
  });

  it("stops retrying after disconnect()", () => {
    const { source, sockets, statuses, latest } = setup();
    source.connect();
    latest().open();
    source.disconnect();
    expect(statuses.at(-1)).toBe("offline");
    latest().drop(); // a late close event from the old socket
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(1);
  });
});
