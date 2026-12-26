import type { AlertLevel, AlertMessage } from "@fleet/shared";
import { receivedAt } from "../../store/alerts";

export const LEVEL_STYLE: Record<AlertLevel, { label: string; badge: string; border: string }> = {
  critical: {
    label: "Critical",
    badge: "bg-red-500/15 text-red-300",
    border: "border-l-red-400",
  },
  warn: {
    label: "Warning",
    badge: "bg-amber-500/15 text-amber-300",
    border: "border-l-amber-400",
  },
};

/** Local wall-clock time the alert arrived, e.g. "14:03:44". */
export function alertTime(alert: AlertMessage, clockOffset: number): string {
  return new Date(receivedAt(alert, clockOffset)).toLocaleTimeString([], { hour12: false });
}
