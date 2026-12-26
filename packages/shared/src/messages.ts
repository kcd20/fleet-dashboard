import type { RobotState, RobotUpdate } from "./robot";

export type AlertLevel = "warn" | "critical";
export type CommandAction = "pause" | "resume" | "dock" | "goto";

export type ServerMessage =
  | { type: "snapshot"; robots: RobotState[] }
  | { type: "delta"; t: number; updates: RobotUpdate[] }
  | { type: "alert"; id: string; robotId: string; level: AlertLevel; message: string; t: number }
  | { type: "ack"; commandId: string; ok: boolean; reason?: string };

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

export type ClientMessage = CommandMessage | ResetMessage;

/** Convenience aliases so code can name a single message variant. */
export type AlertMessage = Extract<ServerMessage, { type: "alert" }>;
export type AckMessage = Extract<ServerMessage, { type: "ack" }>;
