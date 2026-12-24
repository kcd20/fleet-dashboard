/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** WebSocket URL of the simulator, e.g. ws://localhost:8080 or wss://… in production. */
  readonly VITE_WS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
