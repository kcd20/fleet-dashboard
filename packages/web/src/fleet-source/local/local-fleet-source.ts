import type { ClientMessage } from "@fleet/shared";
import { FleetSourceBase } from "../source-base";
import type { FromWorker, ToWorker } from "./protocol";

/** The parts of a Worker this class uses, so tests can pass a fake. */
export interface WorkerLike {
  postMessage(message: ToWorker): void;
  onmessage: ((event: MessageEvent<FromWorker>) => void) | null;
  terminate(): void;
}

export interface LocalFleetSourceOptions {
  robotCount?: number;
  seed?: number;
  createWorker?: () => WorkerLike;
  /** Why demo mode is on, for the badge. Default "requested". */
  reason?: "requested" | "no-server";
}

/** Enough robots to look busy in a demo without needing a fast machine. */
export const DEMO_ROBOT_COUNT = 200;

/**
 * Demo mode: the same simulation as the server, running in a Web Worker in
 * this tab. Implements FleetSource like WebSocketFleetSource, so the UI
 * can't tell them apart. Each tab gets its own private simulation.
 */
export class LocalFleetSource extends FleetSourceBase {
  private worker: WorkerLike | null = null;
  private readonly robotCount: number;
  private readonly seed: number | undefined;
  private readonly createWorker: () => WorkerLike;
  private readonly reason: "requested" | "no-server";

  constructor(options: LocalFleetSourceOptions = {}) {
    super();
    this.robotCount = options.robotCount ?? DEMO_ROBOT_COUNT;
    this.seed = options.seed;
    this.reason = options.reason ?? "requested";
    this.createWorker =
      options.createWorker ??
      (() =>
        // new URL(..., import.meta.url) is the pattern Vite recognises to bundle a worker.
        new Worker(new URL("./sim-worker.ts", import.meta.url), {
          type: "module",
          name: "fleet-simulation",
        }));
  }

  connect(): void {
    if (this.worker) return;
    this.setMode({ kind: "demo", reason: this.reason, serverAvailable: false });
    this.setStatus("connecting");
    const worker = this.createWorker();
    this.worker = worker;
    worker.onmessage = (event) => {
      if (this.worker !== worker) return; // a message from a worker we already stopped
      const data = event.data;
      if (data.kind === "link") this.setStatus(data.up ? "live" : "reconnecting");
      else this.dispatch(data.message);
    };
    const start: ToWorker =
      this.seed === undefined
        ? { kind: "start", robotCount: this.robotCount }
        : { kind: "start", robotCount: this.robotCount, seed: this.seed };
    worker.postMessage(start);
  }

  disconnect(): void {
    const worker = this.worker;
    this.worker = null;
    if (worker) {
      worker.onmessage = null;
      worker.terminate();
    }
    this.setStatus("offline");
  }

  protected send(message: ClientMessage): boolean {
    if (!this.worker || this.currentStatus !== "live") return false;
    this.worker.postMessage({ kind: "client", message });
    return true;
  }
}
