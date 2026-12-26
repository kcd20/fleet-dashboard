import type { AlertMessage } from "@fleet/shared";

export const TOAST_LIFETIME_MS = 8000;
export const MAX_TOASTS = 3;

export interface ToastView {
  /** Newest first, at most MAX_TOASTS. */
  toasts: AlertMessage[];
  /** Further toast-worthy alerts that didn't fit. */
  more: number;
}

/** When the alert reached the browser, in browser time (alert.t is server time). */
export function receivedAt(alert: AlertMessage, clockOffset: number): number {
  return alert.t + clockOffset;
}

/**
 * Which alerts to pop up. Only critical ones (faults, lost contact): at
 * 1,000 robots low-battery warnings arrive several times a second, and
 * toasting them would bury the ones that need action. Every alert still goes
 * to the alert log. Toasts are derived from the alert list rather than kept
 * as separate state, so they expire just by time passing.
 */
export function selectToasts(
  alerts: readonly AlertMessage[],
  dismissed: ReadonlySet<string>,
  clockOffset: number,
  now: number,
): ToastView {
  const toasts: AlertMessage[] = [];
  let more = 0;
  for (const alert of alerts) {
    // Newest first, so everything after the first expired alert is older still.
    if (now - receivedAt(alert, clockOffset) > TOAST_LIFETIME_MS) break;
    if (alert.level !== "critical" || dismissed.has(alert.id)) continue;
    if (toasts.length < MAX_TOASTS) toasts.push(alert);
    else more++;
  }
  return { toasts, more };
}

/** Alerts newer than `readAt` (server time). Alerts are newest first. */
export function countUnread(alerts: readonly AlertMessage[], readAt: number): number {
  let count = 0;
  for (const alert of alerts) {
    if (alert.t <= readAt) break;
    count++;
  }
  return count;
}
