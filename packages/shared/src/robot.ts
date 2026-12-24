export type RobotStatus = "idle" | "moving" | "charging" | "error" | "offline";

export interface RobotState {
  id: string;
  name: string;
  /** Metres on the floor plan. */
  x: number;
  y: number;
  /** Radians. */
  heading: number;
  /** 0–100. */
  battery: number;
  /** m/s. */
  speed: number;
  status: RobotStatus;
  task?: string;
  /** ms timestamp. */
  lastSeen: number;
}

/** A partial update for one robot; `id` is always present. */
export type RobotUpdate = Partial<RobotState> & { id: string };
