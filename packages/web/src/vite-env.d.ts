/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** WebSocket URL of the simulator, e.g. ws://localhost:8080 or wss://… in production. */
  readonly VITE_WS_URL?: string;
  /** "false" turns off the automatic demo-mode fallback when the server is unreachable. */
  readonly VITE_DEMO_FALLBACK?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
