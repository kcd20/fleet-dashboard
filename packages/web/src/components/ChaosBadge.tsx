import { useFleet } from "../store/fleet-store";

/**
 * Shown whenever the server is in CHAOS mode, dev tools or not: anyone
 * watching should know that reconnects and timeouts are deliberate.
 */
export function ChaosBadge() {
  const chaos = useFleet((s) => s.settings?.chaos === true);
  if (!chaos) return null;
  return (
    <span
      title="Chaos mode: the server is dropping and delaying messages and cutting connections on purpose."
      className="rounded-full border border-violet-400/50 bg-violet-500/15 px-2.5 py-0.5 text-xs font-medium text-violet-200"
    >
      Chaos
    </span>
  );
}
