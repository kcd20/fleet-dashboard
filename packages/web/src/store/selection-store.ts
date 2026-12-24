import { create } from "zustand";

interface SelectionState {
  selectedId: string | null;
  select: (id: string | null) => void;
}

/**
 * Which robot the operator has selected. Kept apart from the fleet data
 * because it changes on clicks, not on every frame: components can subscribe
 * to it directly, and the map reads it with getState() in its loop.
 */
export const useSelection = create<SelectionState>()((set) => ({
  selectedId: null,
  select: (id) => set({ selectedId: id }),
}));
