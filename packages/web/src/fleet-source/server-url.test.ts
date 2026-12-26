import { describe, expect, it } from "vitest";
import { DEV_WS_URL, resolveServerUrl } from "./server-url";

describe("resolveServerUrl", () => {
  it("uses VITE_WS_URL when set", () => {
    expect(resolveServerUrl("wss://sim.example.com", false, "https:")).toBe(
      "wss://sim.example.com",
    );
    expect(resolveServerUrl(" ws://localhost:9000 ", true, "http:")).toBe("ws://localhost:9000");
  });

  it("upgrades ws:// to wss:// on an https page", () => {
    expect(resolveServerUrl("ws://sim.example.com", false, "https:")).toBe("wss://sim.example.com");
  });

  it("falls back to the local simulator in dev only", () => {
    expect(resolveServerUrl(undefined, true, "http:")).toBe(DEV_WS_URL);
    expect(resolveServerUrl("", true, "http:")).toBe(DEV_WS_URL);
    expect(resolveServerUrl(undefined, false, "https:")).toBeNull();
  });
});
