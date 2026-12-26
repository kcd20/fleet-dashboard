import { useEffect, useRef, useState } from "react";
import type { FleetSource } from "../../fleet-source";
import { useFleet } from "../../store/fleet-store";
import { setShowFps, useUi } from "../../store/ui-store";
import { useThrottledFleet } from "../../store/use-throttled-fleet";

/** SPEC: the dev panel offers these fleet sizes. */
const ROBOT_COUNTS = [50, 200, 500, 1000] as const;
/** If no snapshot with the new count arrives by then, say so (the server may refuse resets). */
const RESET_TIMEOUT_MS = 5000;

const focusRing = "focus-visible:outline-2 focus-visible:outline-sky-400";

/**
 * A small "Dev" popover in the top bar for testing at different scales.
 * Changing the robot count restarts the simulation for every connected client.
 */
export function DevMenu({ source }: { source: FleetSource }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close on Escape or a click outside, like any popover.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="dev-panel"
        onClick={() => setOpen((o) => !o)}
        className={`rounded border px-2 py-0.5 font-mono text-[11px] ${focusRing} ${
          open
            ? "border-violet-400/60 bg-violet-500/15 text-violet-200"
            : "border-slate-700 text-slate-400 hover:text-slate-200"
        }`}
      >
        Dev
      </button>
      {open && (
        <div
          id="dev-panel"
          role="group"
          aria-label="Developer tools"
          className="absolute top-full right-0 z-20 mt-2 w-72 rounded-lg border border-slate-700 bg-slate-900 p-3 shadow-xl"
        >
          <RobotCountControl source={source} />
          <ChaosToggle source={source} />
          <FpsToggle />
        </div>
      )}
    </div>
  );
}

function RobotCountControl({ source }: { source: FleetSource }) {
  const count = useThrottledFleet((s) => s.robots.size);
  const live = useFleet((s) => s.connection === "live");
  const allowed = useFleet((s) => s.settings?.devControls !== false);
  const demo = useFleet((s) => s.mode.kind === "demo");
  const [requested, setRequested] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);

  // Done once a snapshot with the requested size arrives.
  const resetting = requested !== null && requested !== count;
  useEffect(() => {
    if (!resetting) return;
    const timer = setTimeout(() => setTimedOut(true), RESET_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [resetting, requested]);

  const choose = (n: number) => {
    setTimedOut(false);
    setRequested(source.reset(n) ? n : null);
  };

  return (
    <div>
      <div className="mb-1.5 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
        Robots
      </div>
      <div className="grid grid-cols-4 gap-1">
        {ROBOT_COUNTS.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={count === n}
            disabled={!live || !allowed}
            onClick={() => choose(n)}
            className={`rounded border py-1 text-xs tabular-nums ${focusRing} disabled:opacity-40 ${
              count === n
                ? "border-sky-500/60 bg-sky-500/15 text-sky-200"
                : "border-slate-700 text-slate-300 hover:bg-slate-800"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500" aria-live="polite">
        {!live
          ? "Not connected."
          : !allowed
            ? DEV_CONTROLS_OFF
            : resetting && timedOut
              ? "No response from the server."
              : resetting
                ? `Restarting with ${requested} robots…`
                : `${count} robots. Changing this restarts the simulation ${whoIsAffected(demo)}.`}
      </p>
    </div>
  );
}

/** The server is shared by everyone connected; demo mode runs privately in this tab. */
const whoIsAffected = (demo: boolean) => (demo ? "in this tab only" : "for everyone connected");

const DEV_CONTROLS_OFF = "Turned off on this server (DEV_CONTROLS=false).";

/** Reflects the server's setting, so every open dashboard shows the same state. */
function ChaosToggle({ source }: { source: FleetSource }) {
  const chaos = useFleet((s) => s.settings?.chaos ?? false);
  const live = useFleet((s) => s.connection === "live");
  const allowed = useFleet((s) => s.settings?.devControls !== false);
  const demo = useFleet((s) => s.mode.kind === "demo");
  return (
    <div className="mt-3 border-t border-slate-800 pt-3">
      <label
        className={`flex items-center gap-2 text-xs text-slate-300 ${
          live && allowed ? "cursor-pointer" : "cursor-not-allowed opacity-50"
        }`}
      >
        <input
          type="checkbox"
          checked={chaos}
          disabled={!live || !allowed}
          onChange={(e) => source.setChaos(e.target.checked)}
          className="size-3.5 accent-violet-400"
        />
        Chaos mode
      </label>
      <p className="mt-1 text-xs text-slate-500">
        {allowed
          ? `Drops and delays messages and cuts connections, ${whoIsAffected(demo)}.`
          : DEV_CONTROLS_OFF}
      </p>
    </div>
  );
}

function FpsToggle() {
  const showFps = useUi((s) => s.showFps);
  return (
    <label className="mt-3 flex cursor-pointer items-center gap-2 border-t border-slate-800 pt-3 text-xs text-slate-300">
      <input
        type="checkbox"
        checked={showFps}
        onChange={(e) => setShowFps(e.target.checked)}
        className="size-3.5 accent-sky-400"
      />
      Show FPS overlay
    </label>
  );
}
