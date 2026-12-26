import type { RobotStatus } from "@fleet/shared";

export const STATUS_LABEL: Record<RobotStatus, string> = {
  moving: "Moving",
  idle: "Idle",
  charging: "Charging",
  error: "Error",
  offline: "Offline",
};

/** Tailwind background class for a battery level: red under 15 %, amber under 30 %. */
export function batteryColor(battery: number): string {
  if (battery < 15) return "bg-red-400";
  if (battery < 30) return "bg-amber-400";
  return "bg-emerald-400";
}
