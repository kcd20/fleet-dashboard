import { useFleet } from "../store/fleet-store";

const EXPLANATION = {
  requested: "Demo mode: the robots are simulated in your browser (?demo in the address).",
  unreachable:
    "Demo mode: the fleet server couldn't be reached, so the robots are simulated in your browser.",
  "no-server":
    "Demo mode: this deployment has no fleet server, so the robots are simulated in your browser.",
} as const;

const focusRing = "focus-visible:outline-2 focus-visible:outline-sky-400";

/**
 * Says plainly when the robots are simulated in the browser rather than
 * coming from the server, and offers to switch once the server is back.
 */
export function DemoBadge() {
  const mode = useFleet((s) => s.mode);
  if (mode.kind !== "demo") return null;

  const explanation = EXPLANATION[mode.reason];

  return (
    <div className="flex items-center gap-2">
      <span
        title={explanation}
        className="rounded-full border border-sky-400/50 bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-200"
      >
        Demo mode
        <span className="sr-only">. {explanation}</span>
      </span>
      {mode.serverAvailable && (
        <button
          type="button"
          // A reload starts cleanly against the server; switching in place
          // would make every robot jump to a different fleet mid-view.
          onClick={() => window.location.reload()}
          className={`rounded text-xs font-medium text-sky-300 underline-offset-2 hover:underline ${focusRing}`}
        >
          Server available, switch to live
        </button>
      )}
    </div>
  );
}
