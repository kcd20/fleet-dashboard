import type { RobotState, RobotUpdate } from "./robot";

export type AlertLevel = "warn" | "critical";
export type CommandAction = "pause" | "resume" | "dock" | "goto";

export type ServerMessage =
  | { type: "snapshot"; robots: RobotState[] }
  | { type: "delta"; t: number; updates: RobotUpdate[] }
  | { type: "alert"; id: string; robotId: string; level: AlertLevel; message: string; t: number }
  | { type: "ack"; commandId: string; ok: boolean; reason?: string }
  | SettingsMessage;

/**
 * The server's current settings. Sent after the snapshot on connect, and to
 * everyone whenever they change, so every open dashboard shows the same.
 */
export type SettingsMessage = {
  type: "settings";
  /** CHAOS mode: deltas and acks dropped or delayed, clients disconnected. */
  chaos: boolean;
  /** Whether clients may use the dev controls (reset, chaos). */
  devControls: boolean;
};

/** An operator command for one robot; answered by an ack with the same commandId. */
export type CommandMessage = {
  type: "command";
  commandId: string;
  robotId: string;
  action: CommandAction;
  target?: { x: number; y: number };
};

/**
 * Dev tool: restart the simulation with a different number of robots. Not
 * acked; every connected client gets a fresh snapshot instead.
 */
export type ResetMessage = { type: "reset"; robotCount: number };

/** Dev tool: turn CHAOS mode on or off. Answered by a settings message to everyone. */
export type ChaosMessage = { type: "chaos"; enabled: boolean };

export type ClientMessage = CommandMessage | ResetMessage | ChaosMessage;

/** Convenience aliases so code can name a single message variant. */
export type AlertMessage = Extract<ServerMessage, { type: "alert" }>;
export type AckMessage = Extract<ServerMessage, { type: "ack" }>;
