import type { ConnectionStatus } from "../fleet-source";
import { useFleet } from "../store/fleet-store";

const STYLES: Record<ConnectionStatus, { label: string; dot: string; text: string }> = {
  live: { label: "Live", dot: "bg-emerald-400", text: "text-emerald-300" },
  connecting: { label: "Connecting", dot: "bg-amber-400 animate-pulse", text: "text-amber-300" },
  reconnecting: {
    label: "Reconnecting",
    dot: "bg-amber-400 animate-pulse",
    text: "text-amber-300",
  },
  offline: { label: "Offline", dot: "bg-red-400", text: "text-red-300" },
};

/** Connection state. Changes rarely, so it subscribes to the store directly (no throttle). */
export function ConnectionBadge() {
  const connection = useFleet((s) => s.connection);
  const style = STYLES[connection];
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs font-medium"
    >
      <span className={`size-2 rounded-full ${style.dot}`} aria-hidden="true" />
      <span className={style.text}>{style.label}</span>
    </div>
  );
}
