/** The simulator's address in local dev, when VITE_WS_URL isn't set. */
export const DEV_WS_URL = "ws://localhost:8080";

/**
 * Where the fleet server is, or null if this build has none.
 *
 * - VITE_WS_URL wins. On an https page a ws:// address is upgraded to wss://,
 *   because browsers block insecure WebSockets from secure pages, and every
 *   host that serves the page over TLS terminates TLS for the socket too.
 * - Unset in dev: the local simulator.
 * - Unset in a production build: no server, so the app goes straight to
 *   demo mode instead of trying a localhost address that can't exist.
 */
export function resolveServerUrl(
  configured: string | undefined,
  isDev: boolean,
  pageProtocol: string,
): string | null {
  const url = configured?.trim();
  if (url) return pageProtocol === "https:" ? url.replace(/^ws:\/\//, "wss://") : url;
  return isDev ? DEV_WS_URL : null;
}
