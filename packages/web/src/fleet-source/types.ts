import type {
  AckMessage,
  AlertMessage,
  CommandMessage,
  RobotState,
  RobotUpdate,
  SettingsMessage,
} from "@fleet/shared";

export type ConnectionStatus = "connecting" | "live" | "reconnecting" | "offline";

export interface DeltaBatch {
  /** Server time (ms) when the delta was produced. */
  t: number;
  updates: RobotUpdate[];
}

export type Unsubscribe = () => void;

/**
 * Where fleet data comes from. The UI only ever talks to this interface, so
 * the WebSocket source (live server) and the Web Worker source (demo mode,
 * Phase 5) are interchangeable.
 */
export interface FleetSource {
  connect(): void;
  disconnect(): void;
  onSnapshot(listener: (robots: RobotState[]) => void): Unsubscribe;
  onDelta(listener: (delta: DeltaBatch) => void): Unsubscribe;
  onAlert(listener: (alert: AlertMessage) => void): Unsubscribe;
  onAck(listener: (ack: AckMessage) => void): Unsubscribe;
  /** The server's settings (chaos, dev controls): on connect and whenever they change. */
  onSettings(listener: (settings: SettingsMessage) => void): Unsubscribe;
  onStatus(listener: (status: ConnectionStatus) => void): Unsubscribe;
  /** Returns false if there is no open connection, so nothing was sent. */
  sendCommand(command: CommandMessage): boolean;
  /** Dev tool: restart the simulation with this many robots. False if not connected. */
  reset(robotCount: number): boolean;
  /** Dev tool: turn the server's CHAOS mode on or off. False if not connected. */
  setChaos(enabled: boolean): boolean;
}
