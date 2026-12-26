import { create } from "zustand";

export type SidebarTab = "fleet" | "alerts";

interface UiState {
  sidebarTab: SidebarTab;
  /** Server time of the newest alert the operator has seen in the log. */
  alertsReadAt: number;
  /** Dev tool: FPS overlay on the map. Remembered across reloads. */
  showFps: boolean;
}

const SHOW_FPS_KEY = "fleet-dashboard.showFps";

// localStorage can throw (privacy modes, storage disabled); the setting is just a convenience.
function readFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

function writeFlag(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Not remembered; nothing else to do.
  }
}

/** Small UI state shared across components (e.g. a toast opening the alert log). */
export const useUi = create<UiState>()(() => ({
  sidebarTab: "fleet",
  alertsReadAt: 0,
  showFps: readFlag(SHOW_FPS_KEY),
}));

export const showSidebarTab = (sidebarTab: SidebarTab) => useUi.setState({ sidebarTab });
export const markAlertsRead = (t: number) =>
  useUi.setState((s) => (t > s.alertsReadAt ? { alertsReadAt: t } : s));
export const setShowFps = (showFps: boolean) => {
  writeFlag(SHOW_FPS_KEY, showFps);
  useUi.setState({ showFps });
};
