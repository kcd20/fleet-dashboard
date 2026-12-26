import { create } from "zustand";

export type SidebarTab = "fleet" | "alerts";

interface UiState {
  sidebarTab: SidebarTab;
  /** Server time of the newest alert the operator has seen in the log. */
  alertsReadAt: number;
}

/** Small UI state shared across components (e.g. a toast opening the alert log). */
export const useUi = create<UiState>()(() => ({ sidebarTab: "fleet", alertsReadAt: 0 }));

export const showSidebarTab = (sidebarTab: SidebarTab) => useUi.setState({ sidebarTab });
export const markAlertsRead = (t: number) =>
  useUi.setState((s) => (t > s.alertsReadAt ? { alertsReadAt: t } : s));
