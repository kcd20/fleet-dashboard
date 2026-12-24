// Pure, environment-agnostic simulation logic (no Node or DOM APIs).
// Exported as "@fleet/simulator/engine" so the browser's LocalFleetSource
// (Web Worker, Phase 5) runs the exact same code as the server.
export { createWarehouseLayout } from "./layout";
export { createSimulation, getSnapshot, tick } from "./simulation";
export type { SimulationOptions, TickResult } from "./simulation";
export { applyCommand } from "./commands";
export type { CommandResult } from "./commands";
export type { Simulation } from "./types";
export { SIM } from "./config";
