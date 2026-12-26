/** Upper bound for ROBOT_COUNT and for reset messages. */
export const MAX_ROBOT_COUNT = 5000;

export interface ServerConfig {
  port: number;
  robotCount: number;
  chaos: boolean;
  /** Whether clients may use the dev controls: robot count and chaos mode. */
  devControls: boolean;
  /** Fixed seed for a reproducible run; random when unset. */
  seed?: number;
}

type Env = Record<string, string | undefined>;

/** Reads PORT, ROBOT_COUNT, CHAOS, DEV_CONTROLS and SEED. Throws a readable error on bad values. */
export function readConfig(env: Env): ServerConfig {
  const config: ServerConfig = {
    port: readInt(env, "PORT", 8080, 0, 65535),
    robotCount: readInt(env, "ROBOT_COUNT", 50, 1, MAX_ROBOT_COUNT),
    chaos: env.CHAOS === "true" || env.CHAOS === "1",
    // On unless turned off: handy in dev, but a public deployment may not
    // want any visitor changing the fleet size or chaos mode for everyone.
    devControls: env.DEV_CONTROLS !== "false" && env.DEV_CONTROLS !== "0",
  };
  if (env.SEED) config.seed = readInt(env, "SEED", 0, 0, 2 ** 32 - 1);
  return config;
}

function readInt(env: Env, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}, got "${raw}"`);
  }
  return value;
}
