import { describe, expect, it } from "vitest";
import { parseClientMessage } from "./protocol";

const valid = { type: "command", commandId: "c1", robotId: "robot-1", action: "dock" };
const parse = (value: unknown) => parseClientMessage(JSON.stringify(value));

describe("parseClientMessage", () => {
  it("accepts a valid command", () => {
    expect(parse(valid)).toEqual({ ok: true, message: valid });
  });

  it("accepts a goto target and drops unknown fields", () => {
    const result = parse({ ...valid, action: "goto", target: { x: 1, y: 2 }, extra: true });
    expect(result).toEqual({
      ok: true,
      message: { ...valid, action: "goto", target: { x: 1, y: 2 } },
    });
  });

  it("rejects non-JSON and non-objects", () => {
    expect(parseClientMessage("{oops")).toEqual({ ok: false, reason: "Message is not valid JSON" });
    expect(parse([1, 2])).toMatchObject({ ok: false });
    expect(parse(null)).toMatchObject({ ok: false });
  });

  it("keeps the commandId on failures so the client can still be told", () => {
    expect(parse({ ...valid, action: "selfdestruct" })).toEqual({
      ok: false,
      reason: "Unknown action",
      commandId: "c1",
    });
  });

  it("rejects missing fields and bad targets", () => {
    expect(parse({ ...valid, commandId: "" })).toMatchObject({
      ok: false,
      reason: "Missing commandId",
    });
    expect(parse({ ...valid, robotId: 7 })).toMatchObject({ ok: false, reason: "Missing robotId" });
    expect(parse({ ...valid, target: { x: "1", y: 2 } })).toMatchObject({ ok: false });
    expect(parseClientMessage(JSON.stringify("just a string"))).toMatchObject({ ok: false });
  });

  it("accepts a reset with a sensible robot count", () => {
    expect(parse({ type: "reset", robotCount: 200 })).toEqual({
      ok: true,
      message: { type: "reset", robotCount: 200 },
    });
    expect(parse({ type: "reset", robotCount: 0 })).toMatchObject({ ok: false });
    expect(parse({ type: "reset", robotCount: 2.5 })).toMatchObject({ ok: false });
    expect(parse({ type: "reset", robotCount: 1e6 })).toMatchObject({ ok: false });
    expect(parse({ type: "reset" })).toMatchObject({ ok: false });
  });

  it("accepts a chaos toggle with a boolean", () => {
    expect(parse({ type: "chaos", enabled: true })).toEqual({
      ok: true,
      message: { type: "chaos", enabled: true },
    });
    expect(parse({ type: "chaos", enabled: "yes" })).toMatchObject({ ok: false });
  });
});
