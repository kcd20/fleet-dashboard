import type {
  AckMessage,
  AlertMessage,
  ClientMessage,
  CommandMessage,
  RobotState,
  ServerMessage,
  SettingsMessage,
} from "@fleet/shared";
import { backoffDelay } from "./backoff";
import { Emitter } from "./emitter";
import type { ConnectionStatus, DeltaBatch, FleetSource } from "./types";

/** The parts of the browser WebSocket this class uses, so tests can pass a fake. */
export type SocketLike = Pick<
  WebSocket,
  "readyState" | "onopen" | "onclose" | "onmessage" | "send" | "close"
>;

export interface WebSocketFleetSourceOptions {
  createSocket?: (url: string) => SocketLike;
  /** After this many failed attempts in a row, report "offline" (retries continue). */
  offlineAfterAttempts?: number;
  /** A live connection silent for this long is treated as dead. */
  silenceTimeoutMs?: number;
}

const CONNECTING = 0;
const OPEN = 1;

export class WebSocketFleetSource implements FleetSource {
  private readonly snapshot = new Emitter<RobotState[]>();
  private readonly delta = new Emitter<DeltaBatch>();
  private readonly alert = new Emitter<AlertMessage>();
  private readonly ack = new Emitter<AckMessage>();
  private readonly settings = new Emitter<SettingsMessage>();
  private readonly status = new Emitter<ConnectionStatus>();

  private readonly createSocket: (url: string) => SocketLike;
  private readonly offlineAfterAttempts: number;
  private readonly silenceTimeoutMs: number;

  private socket: SocketLike | null = null;
  private wanted = false;
  private everLive = false;
  private failedAttempts = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private lastMessageAt = 0;
  private currentStatus: ConnectionStatus = "offline";

  constructor(
    private readonly url: string,
    options: WebSocketFleetSourceOptions = {},
  ) {
    this.createSocket = options.createSocket ?? ((u) => new WebSocket(u));
    this.offlineAfterAttempts = options.offlineAfterAttempts ?? 4;
    this.silenceTimeoutMs = options.silenceTimeoutMs ?? 5000;
  }

  connect(): void {
    if (this.wanted) return;
    this.wanted = true;
    this.everLive = false;
    this.failedAttempts = 0;
    this.open();
  }

  disconnect(): void {
    this.wanted = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.dropSocket();
    this.setStatus("offline");
  }

  onSnapshot = (l: (robots: RobotState[]) => void) => this.snapshot.on(l);
  onDelta = (l: (delta: DeltaBatch) => void) => this.delta.on(l);
  onAlert = (l: (alert: AlertMessage) => void) => this.alert.on(l);
  onAck = (l: (ack: AckMessage) => void) => this.ack.on(l);
  onStatus = (l: (status: ConnectionStatus) => void) => this.status.on(l);
  onSettings = (l: (settings: SettingsMessage) => void) => this.settings.on(l);

  sendCommand(command: CommandMessage): boolean {
    return this.send(command);
  }

  reset(robotCount: number): boolean {
    return this.send({ type: "reset", robotCount });
  }

  setChaos(enabled: boolean): boolean {
    return this.send({ type: "chaos", enabled });
  }

  private send(message: ClientMessage): boolean {
    if (this.socket?.readyState !== OPEN || this.currentStatus !== "live") return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  private open(): void {
    this.setStatus(this.pendingStatus());
    const socket = this.createSocket(this.url);
    this.socket = socket;

    socket.onopen = () => {
      this.failedAttempts = 0;
      this.everLive = true;
      this.lastMessageAt = Date.now();
      this.startWatchdog();
      this.setStatus("live");
    };
    socket.onmessage = (event) => {
      this.lastMessageAt = Date.now();
      if (typeof event.data === "string") this.handleMessage(event.data);
    };
    // The browser fires `error` then `close`, so all the retry logic hangs off close.
    socket.onclose = () => {
      if (this.socket !== socket) return; // an old socket we already gave up on
      this.socket = null;
      this.stopWatchdog();
      if (this.wanted) this.scheduleRetry();
    };
  }

  private scheduleRetry(): void {
    const delay = backoffDelay(this.failedAttempts);
    this.failedAttempts++;
    this.setStatus(this.pendingStatus());
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.wanted) this.open();
    }, delay);
  }

  /** What to show while not connected: depends on history and how long it's been failing. */
  private pendingStatus(): ConnectionStatus {
    if (this.failedAttempts >= this.offlineAfterAttempts) return "offline";
    return this.everLive ? "reconnecting" : "connecting";
  }

  // A connection can die without a close event (laptop sleep, network switch).
  // The server sends something at least every second, so silence means dead.
  private startWatchdog(): void {
    this.stopWatchdog();
    this.watchdog = setInterval(() => {
      if (Date.now() - this.lastMessageAt <= this.silenceTimeoutMs) return;
      this.dropSocket();
      if (this.wanted) this.scheduleRetry();
    }, 1000);
  }

  private stopWatchdog(): void {
    if (this.watchdog) clearInterval(this.watchdog);
    this.watchdog = null;
  }

  private dropSocket(): void {
    this.stopWatchdog();
    const socket = this.socket;
    this.socket = null; // its late close event is ignored (see onclose)
    if (!socket) return;
    socket.onmessage = null;
    // Closing a socket that is still connecting makes the browser log a
    // warning. That happens on every dev load (StrictMode mounts twice), so
    // let it finish opening and close it then, quietly.
    if (socket.readyState === CONNECTING) socket.onopen = () => socket.close();
    else socket.close();
  }

  private handleMessage(raw: string): void {
    let message: ServerMessage;
    try {
      // Our own server, so a type check on `type` is enough; a malformed
      // message is logged and skipped rather than crashing the dashboard.
      message = JSON.parse(raw) as ServerMessage;
    } catch {
      console.warn("[fleet] ignoring a message that is not JSON");
      return;
    }
    switch (message.type) {
      case "snapshot":
        this.snapshot.emit(message.robots);
        break;
      case "delta":
        this.delta.emit({ t: message.t, updates: message.updates });
        break;
      case "alert":
        this.alert.emit(message);
        break;
      case "ack":
        this.ack.emit(message);
        break;
      case "settings":
        this.settings.emit(message);
        break;
      default:
        console.warn("[fleet] ignoring unknown message", message);
    }
  }

  private setStatus(status: ConnectionStatus): void {
    if (status === this.currentStatus) return;
    this.currentStatus = status;
    this.status.emit(status);
  }
}
