import type { RobotState, RobotUpdate } from "./robot";

export type AlertLevel = "warn" | "critical";
export type CommandAction = "pause" | "resume" | "dock" | "goto";

export type ServerMessage =
  | { type: "snapshot"; robots: RobotState[] }
  | { type: "delta"; t: number; updates: RobotUpdate[] }
  | { type: "alert"; id: string; robotId: string; level: AlertLevel; message: string; t: number }
  | { type: "ack"; commandId: string; ok: boolean; reason?: string };

export type ClientMessage = {
  type: "command";
  commandId: string;
  robotId: string;
  action: CommandAction;
  target?: { x: number; y: number };
};
