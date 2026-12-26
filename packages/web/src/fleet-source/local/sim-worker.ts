// Web Worker entry: runs the simulation off the main thread, so ticking
// 1,000 robots never competes with rendering. Vite bundles this file
// (see LocalFleetSource) along with the shared engine it imports.
import { createLocalHost } from "./local-host";
import type { LocalHost } from "./local-host";
import type { FromWorker, ToWorker } from "./protocol";

let host: LocalHost | null = null;
const post = (message: FromWorker) => self.postMessage(message);

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  switch (message.kind) {
    case "start":
      host?.stop();
      host = createLocalHost(
        post,
        message.seed === undefined
          ? { robotCount: message.robotCount }
          : { robotCount: message.robotCount, seed: message.seed },
      );
      break;
    case "client":
      host?.receive(message.message);
      break;
    case "stop":
      host?.stop();
      host = null;
      break;
  }
};
