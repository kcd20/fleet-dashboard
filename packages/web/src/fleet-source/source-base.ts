import type {
  AckMessage,
  AlertMessage,
  ClientMessage,
  CommandMessage,
  RobotState,
  ServerMessage,
  SettingsMessage,
} from "@fleet/shared";
import { Emitter } from "./emitter";
import type { ConnectionStatus, DeltaBatch, FleetSource, SourceMode } from "./types";

/**
 * What every FleetSource shares: listeners, the connection status, routing a
 * server message to the right listeners, and the client-message helpers.
 * Subclasses only decide how messages travel (WebSocket, Web Worker).
 */
export abstract class FleetSourceBase implements FleetSource {
  private readonly snapshotEvents = new Emitter<RobotState[]>();
  private readonly deltaEvents = new Emitter<DeltaBatch>();
  private readonly alertEvents = new Emitter<AlertMessage>();
  private readonly ackEvents = new Emitter<AckMessage>();
  private readonly settingsEvents = new Emitter<SettingsMessage>();
  private readonly statusEvents = new Emitter<ConnectionStatus>();
  private readonly modeEvents = new Emitter<SourceMode>();
  protected currentStatus: ConnectionStatus = "offline";

  abstract connect(): void;
  abstract disconnect(): void;
  /** Hands a message to the transport; false if it can't be sent right now. */
  protected abstract send(message: ClientMessage): boolean;

  onSnapshot = (l: (robots: RobotState[]) => void) => this.snapshotEvents.on(l);
  onDelta = (l: (delta: DeltaBatch) => void) => this.deltaEvents.on(l);
  onAlert = (l: (alert: AlertMessage) => void) => this.alertEvents.on(l);
  onAck = (l: (ack: AckMessage) => void) => this.ackEvents.on(l);
  onStatus = (l: (status: ConnectionStatus) => void) => this.statusEvents.on(l);
  onSettings = (l: (settings: SettingsMessage) => void) => this.settingsEvents.on(l);
  onMode = (l: (mode: SourceMode) => void) => this.modeEvents.on(l);

  sendCommand(command: CommandMessage): boolean {
    return this.send(command);
  }

  reset(robotCount: number): boolean {
    return this.send({ type: "reset", robotCount });
  }

  setChaos(enabled: boolean): boolean {
    return this.send({ type: "chaos", enabled });
  }

  protected dispatch(message: ServerMessage): void {
    switch (message.type) {
      case "snapshot":
        this.snapshotEvents.emit(message.robots);
        break;
      case "delta":
        this.deltaEvents.emit({ t: message.t, updates: message.updates });
        break;
      case "alert":
        this.alertEvents.emit(message);
        break;
      case "ack":
        this.ackEvents.emit(message);
        break;
      case "settings":
        this.settingsEvents.emit(message);
        break;
      default:
        console.warn("[fleet] ignoring unknown message", message);
    }
  }

  protected setMode(mode: SourceMode): void {
    this.modeEvents.emit(mode);
  }

  protected setStatus(status: ConnectionStatus): void {
    if (status === this.currentStatus) return;
    this.currentStatus = status;
    this.statusEvents.emit(status);
  }
}
