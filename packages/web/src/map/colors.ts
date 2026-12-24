import type { RobotStatus } from "@fleet/shared";

// Tailwind palette values, so the canvas matches the rest of the UI.
export const STATUS_COLORS: Record<RobotStatus, string> = {
  moving: "#38bdf8", // sky-400
  idle: "#94a3b8", // slate-400
  charging: "#34d399", // emerald-400
  error: "#f87171", // red-400
  offline: "#71717a", // zinc-500
};

/** Robots not heard from for over 3 s, whatever their last status. */
export const STALE_COLOR = "#64748b"; // slate-500

export const MAP_COLORS = {
  background: "#020617", // slate-950
  floor: "#0b1222",
  lane: "#1e293b", // slate-800
  shelving: "#334155", // slate-700
  bay: "#475569", // slate-600
  dock: "#10b981", // emerald-500
  label: "#64748b", // slate-500
  heading: "#e2e8f0", // slate-200
  selection: "#fbbf24", // amber-400: stands out against every status colour
} as const;
