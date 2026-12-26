import type { ClientMessage, CommandMessage } from "@fleet/shared";
import { MAX_ROBOT_COUNT } from "./config";

export type ParseResult =
  { ok: true; message: ClientMessage } | { ok: false; reason: string; commandId?: string };

const ACTIONS: readonly string[] = [
  "pause",
  "resume",
  "dock",
  "goto",
] satisfies CommandMessage["action"][];

/**
 * Validates a raw message from a client. Anything arriving over the network
 * is untrusted, so check every field rather than casting. If the message is
 * bad but has a commandId, the caller can still send a failed ack.
 */
export function parseClientMessage(raw: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "Message is not valid JSON" };
  }
  if (!isRecord(data)) return { ok: false, reason: "Message must be an object" };

  const commandId = typeof data.commandId === "string" ? data.commandId : undefined;
  const fail = (reason: string): ParseResult =>
    commandId === undefined ? { ok: false, reason } : { ok: false, reason, commandId };

  if (data.type === "reset") {
    const count = data.robotCount;
    if (
      typeof count !== "number" ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > MAX_ROBOT_COUNT
    ) {
      return fail(`robotCount must be a whole number from 1 to ${MAX_ROBOT_COUNT}`);
    }
    return { ok: true, message: { type: "reset", robotCount: count } };
  }
  if (data.type === "chaos") {
    if (typeof data.enabled !== "boolean") return fail("enabled must be true or false");
    return { ok: true, message: { type: "chaos", enabled: data.enabled } };
  }
  if (data.type !== "command") return fail("Unknown message type");
  if (commandId === undefined || commandId === "") return fail("Missing commandId");
  if (typeof data.robotId !== "string") return fail("Missing robotId");
  if (typeof data.action !== "string" || !ACTIONS.includes(data.action)) {
    return fail("Unknown action");
  }
  const action = data.action as CommandMessage["action"];
  const message: CommandMessage = { type: "command", commandId, robotId: data.robotId, action };

  if (data.target !== undefined) {
    const t = data.target;
    if (!isRecord(t) || !isFiniteNumber(t.x) || !isFiniteNumber(t.y)) {
      return fail("Target must be { x, y } numbers");
    }
    message.target = { x: t.x, y: t.y };
  }
  return { ok: true, message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
