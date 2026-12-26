import type { AckMessage, CommandAction } from "@fleet/shared";

/** SPEC: a command with no ack after 5 s is shown as timed out. */
export const COMMAND_TIMEOUT_MS = 5000;
/** Only recent commands matter to the operator; older ones are dropped. */
export const MAX_TRACKED_COMMANDS = 50;

export type CommandStatus = "pending" | "confirmed" | "failed" | "timedout";

export interface TrackedCommand {
  id: string;
  robotId: string;
  action: CommandAction;
  target?: { x: number; y: number };
  status: CommandStatus;
  /** Why it failed (from the server, or "Not connected"). */
  reason?: string;
  sentAt: number;
  settledAt?: number;
  /** The ack arrived after the command had already timed out. */
  late?: boolean;
}

/** Adds a just-sent command, newest first. */
export function trackSent(commands: TrackedCommand[], command: TrackedCommand): TrackedCommand[] {
  return [command, ...commands].slice(0, MAX_TRACKED_COMMANDS);
}

function update(
  commands: TrackedCommand[],
  id: string,
  change: (command: TrackedCommand) => TrackedCommand | null,
): TrackedCommand[] {
  const index = commands.findIndex((c) => c.id === id);
  const current = commands[index];
  if (!current) return commands;
  const next = change(current);
  if (!next) return commands;
  const out = commands.slice();
  out[index] = next;
  return out;
}

/**
 * Settles a command from its ack. A timed-out command can still be settled:
 * the server may have applied it and only the ack was slow (chaos mode), so
 * the operator should see what really happened, marked as late.
 * Returns the same array when nothing changes.
 */
export function applyAck(
  commands: TrackedCommand[],
  ack: AckMessage,
  now: number,
): TrackedCommand[] {
  return update(commands, ack.commandId, (c) => {
    if (c.status !== "pending" && c.status !== "timedout") return null; // already settled
    const settled: TrackedCommand = {
      ...c,
      status: ack.ok ? "confirmed" : "failed",
      settledAt: now,
      late: c.status === "timedout",
    };
    if (!ack.ok) settled.reason = ack.reason ?? "Rejected";
    return settled;
  });
}

/** Marks a command as timed out if it is still waiting for its ack. */
export function expire(commands: TrackedCommand[], id: string, now: number): TrackedCommand[] {
  return update(commands, id, (c) =>
    c.status === "pending" ? { ...c, status: "timedout", settledAt: now } : null,
  );
}
