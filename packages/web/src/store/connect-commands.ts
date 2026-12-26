import type { CommandMessage } from "@fleet/shared";
import type { StoreApi } from "zustand";
import type { FleetSource } from "../fleet-source/types";
import { useCommands } from "./command-store";
import type { CommandState, SendCommand } from "./command-store";
import { applyAck, COMMAND_TIMEOUT_MS, expire, trackSent } from "./commands";
import type { TrackedCommand } from "./commands";

interface Options {
  timeoutMs?: number;
  now?: () => number;
  newId?: () => string;
}

/**
 * Lets the UI send commands through a FleetSource and tracks each one:
 * pending until its ack arrives (confirmed / failed), or timed out after 5 s.
 * Acks are rare, so unlike robot deltas they go straight into the store.
 * Returns a cleanup function (safe to use as a useEffect cleanup).
 */
export function connectCommands(
  source: FleetSource,
  store: StoreApi<CommandState> = useCommands,
  {
    timeoutMs = COMMAND_TIMEOUT_MS,
    now = () => Date.now(),
    newId = () => crypto.randomUUID(),
  }: Options = {},
): () => void {
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const send: SendCommand = (robotId, action, target) => {
    const id = newId();
    const message: CommandMessage = { type: "command", commandId: id, robotId, action };
    if (target) message.target = target;
    const sent = source.sendCommand(message);
    const tracked: TrackedCommand = { id, robotId, action, status: "pending", sentAt: now() };
    if (target) tracked.target = target;
    if (!sent) {
      tracked.status = "failed";
      tracked.reason = "Not connected";
      tracked.settledAt = tracked.sentAt;
    }
    store.setState((s) => ({ commands: trackSent(s.commands, tracked) }));
    if (!sent) return;
    const timer = setTimeout(() => {
      timers.delete(timer);
      store.setState((s) => ({ commands: expire(s.commands, id, now()) }));
    }, timeoutMs);
    timers.add(timer);
  };

  const unsubscribe = source.onAck((ack) =>
    store.setState((s) => ({ commands: applyAck(s.commands, ack, now()) })),
  );
  store.setState({ send });

  return () => {
    unsubscribe();
    for (const timer of timers) clearTimeout(timer);
    store.setState({ send: null });
  };
}
