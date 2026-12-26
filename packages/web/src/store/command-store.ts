import type { CommandAction } from "@fleet/shared";
import { create } from "zustand";
import type { TrackedCommand } from "./commands";

export type SendCommand = (
  robotId: string,
  action: CommandAction,
  target?: { x: number; y: number },
) => void;

export interface CommandState {
  /** Newest first. Changes only when a command is sent or settles, so components subscribe directly. */
  commands: TrackedCommand[];
  /** Set by connectCommands(); null when no source is wired up. */
  send: SendCommand | null;
  /** The robot waiting for a "goto" target to be clicked on the map, if any. */
  pickingFor: string | null;
}

export const useCommands = create<CommandState>()(() => ({
  commands: [],
  send: null,
  pickingFor: null,
}));

export const startPicking = (robotId: string) => useCommands.setState({ pickingFor: robotId });
export const cancelPicking = () => useCommands.setState({ pickingFor: null });
