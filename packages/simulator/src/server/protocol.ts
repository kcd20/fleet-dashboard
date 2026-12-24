import type { ClientMessage } from "@fleet/shared";

export type ParseResult =
  { ok: true; message: ClientMessage } | { ok: false; reason: string; commandId?: string };

const ACTIONS: readonly string[] = [
  "pause",
  "resume",
  "dock",
  "goto",
] satisfies ClientMessage["action"][];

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

  if (data.type !== "command") return fail("Unknown message type");
  if (commandId === undefined || commandId === "") return fail("Missing commandId");
  if (typeof data.robotId !== "string") return fail("Missing robotId");
  if (typeof data.action !== "string" || !ACTIONS.includes(data.action)) {
    return fail("Unknown action");
  }
  const action = data.action as ClientMessage["action"];
  const message: ClientMessage = { type: "command", commandId, robotId: data.robotId, action };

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
