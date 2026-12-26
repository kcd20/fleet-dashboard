import type {
  AckMessage,
  AlertMessage,
  CommandMessage,
  RobotState,
  SettingsMessage,
} from "@fleet/shared";
import { Emitter } from "./emitter";
import type { ConnectionStatus, DeltaBatch, FleetSource, SourceMode, Unsubscribe } from "./types";

/** How long the server gets to go live before the dashboard falls back to demo mode. */
export const FALLBACK_AFTER_MS = 5000;

/**
 * Tries the server first. If it isn't live within FALLBACK_AFTER_MS, or
 * reports offline sooner, it switches to an in-browser simulation, so a
 * visitor always sees a working dashboard.
 *
 * It only falls back on first load. Once the server has been live, a drop
 * shows as "reconnecting" with the real (stale) data: silently swapping in
 * simulated robots mid-session would mislead an operator.
 *
 * While in demo mode the server source keeps retrying with its usual
 * backoff, but nothing it sends is used. When it goes live, it is closed
 * again and the mode reports serverAvailable, so the UI can offer to switch.
 */
export class AutoFleetSource implements FleetSource {
  private readonly snapshotEvents = new Emitter<RobotState[]>();
  private readonly deltaEvents = new Emitter<DeltaBatch>();
  private readonly alertEvents = new Emitter<AlertMessage>();
  private readonly ackEvents = new Emitter<AckMessage>();
  private readonly settingsEvents = new Emitter<SettingsMessage>();
  private readonly statusEvents = new Emitter<ConnectionStatus>();
  private readonly modeEvents = new Emitter<SourceMode>();

  private active: FleetSource | null = null;
  private unwire: Unsubscribe[] = [];
  private watchers: Unsubscribe[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly server: FleetSource,
    private readonly createDemo: () => FleetSource,
    private readonly fallbackAfterMs = FALLBACK_AFTER_MS,
  ) {}

  connect(): void {
    if (this.active) return;
    this.use(this.server);
    this.modeEvents.emit({ kind: "server" });
    const stopWatching = this.server.onStatus((status) => {
      if (status === "live")
        this.stopWaiting(); // made it: never fall back from here on
      else if (status === "offline") this.fallBack();
    });
    this.watchers.push(stopWatching);
    this.timer = setTimeout(() => this.fallBack(), this.fallbackAfterMs);
    this.server.connect();
  }

  disconnect(): void {
    this.stopWaiting();
    // Disconnect while still wired, so the final "offline" reaches listeners.
    const active = this.active;
    active?.disconnect();
    if (active !== this.server) this.server.disconnect();
    for (const off of this.unwire) off();
    this.unwire = [];
    this.active = null;
  }

  onSnapshot = (l: (robots: RobotState[]) => void) => this.snapshotEvents.on(l);
  onDelta = (l: (delta: DeltaBatch) => void) => this.deltaEvents.on(l);
  onAlert = (l: (alert: AlertMessage) => void) => this.alertEvents.on(l);
  onAck = (l: (ack: AckMessage) => void) => this.ackEvents.on(l);
  onSettings = (l: (settings: SettingsMessage) => void) => this.settingsEvents.on(l);
  onStatus = (l: (status: ConnectionStatus) => void) => this.statusEvents.on(l);
  onMode = (l: (mode: SourceMode) => void) => this.modeEvents.on(l);

  sendCommand(command: CommandMessage): boolean {
    return this.active?.sendCommand(command) ?? false;
  }

  reset(robotCount: number): boolean {
    return this.active?.reset(robotCount) ?? false;
  }

  setChaos(enabled: boolean): boolean {
    return this.active?.setChaos(enabled) ?? false;
  }

  private fallBack(): void {
    if (this.active !== this.server) return; // already in demo mode, or disconnected
    this.stopWaiting();
    for (const off of this.unwire) off(); // ignore the server from now on…
    const demo = this.createDemo();
    this.use(demo);
    this.modeEvents.emit({ kind: "demo", reason: "unreachable", serverAvailable: false });
    // …except to notice when it comes back.
    const stopProbing = this.server.onStatus((status) => {
      if (status !== "live") return;
      stopProbing();
      this.server.disconnect();
      this.modeEvents.emit({ kind: "demo", reason: "unreachable", serverAvailable: true });
    });
    this.watchers.push(stopProbing);
    demo.connect();
  }

  /** Forwards everything from `source` to this source's listeners. */
  private use(source: FleetSource): void {
    this.active = source;
    this.unwire = [
      source.onSnapshot((v) => this.snapshotEvents.emit(v)),
      source.onDelta((v) => this.deltaEvents.emit(v)),
      source.onAlert((v) => this.alertEvents.emit(v)),
      source.onAck((v) => this.ackEvents.emit(v)),
      source.onSettings((v) => this.settingsEvents.emit(v)),
      source.onStatus((v) => this.statusEvents.emit(v)),
    ];
  }

  private stopWaiting(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const off of this.watchers) off();
    this.watchers = [];
  }
}
