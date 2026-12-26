// Node entry point: reads env config and starts the WebSocket server.
import { createChaos } from "./chaos";
import { readConfig } from "./config";
import { startFleetServer } from "./fleet-server";

const log = (message: string) => console.log(`[simulator] ${message}`);

async function main() {
  const config = readConfig(process.env);
  const server = await startFleetServer({
    port: config.port,
    robotCount: config.robotCount,
    ...(config.seed === undefined ? {} : { seed: config.seed }),
    chaos: config.chaos ? createChaos() : null,
    allowReset: config.allowReset,
    log,
  });

  // Close cleanly so `tsx watch` restarts don't leave the port in use.
  const shutdown = () => {
    log("shutting down");
    void server.close().then(() => process.exit(0));
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

main().catch((err: unknown) => {
  console.error(`[simulator] failed to start: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
