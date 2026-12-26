import type { CommandAction, RobotState } from "@fleet/shared";
import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { cancelPicking, startPicking, useCommands } from "../../store/command-store";
import type { CommandStatus, TrackedCommand } from "../../store/commands";
import { useFleet } from "../../store/fleet-store";

const ACTION_LABEL: Record<CommandAction, string> = {
  pause: "Pause",
  resume: "Resume",
  dock: "Send to dock",
  goto: "Go to",
};

const STATUS_STYLE: Record<CommandStatus, { icon: string; className: string }> = {
  pending: { icon: "…", className: "text-sky-300" },
  confirmed: { icon: "✓", className: "text-emerald-300" },
  failed: { icon: "✕", className: "text-red-300" },
  timedout: { icon: "!", className: "text-amber-300" },
};

/** How many of the robot's latest commands to show. */
const RECENT = 3;

function describe(command: TrackedCommand): string {
  const what =
    command.action === "goto" && command.target
      ? `Go to ${command.target.x.toFixed(1)}, ${command.target.y.toFixed(1)}`
      : ACTION_LABEL[command.action];
  const late = command.late ? " (late reply)" : "";
  switch (command.status) {
    case "pending":
      return `${what}: sending…`;
    case "confirmed":
      return `${what}: confirmed${late}`;
    case "failed":
      return `${what}: failed, ${command.reason ?? "rejected"}${late}`;
    case "timedout":
      // The server may have applied it and only the reply was lost, so don't imply it failed.
      return `${what}: no reply after 5 s, it may still have been applied`;
  }
}

/**
 * Command buttons for the selected robot, plus the fate of its last few
 * commands. Subscribes directly to the command store: it only changes when
 * a command is sent or settles, never on robot movement.
 */
export function RobotCommands({ robot, stale }: { robot: RobotState; stale: boolean }) {
  const connection = useFleet((s) => s.connection);
  const send = useCommands((s) => s.send);
  const picking = useCommands((s) => s.pickingFor === robot.id);
  const recent = useCommands(
    useShallow((s) => s.commands.filter((c) => c.robotId === robot.id).slice(0, RECENT)),
  );

  // While picking a goto target, Escape cancels it instead of clearing the
  // selection (capture phase, so the map and list never see the key).
  // Unmounting (closing the drawer, switching robots) also cancels.
  useEffect(() => {
    if (!picking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      cancelPicking();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      cancelPicking();
    };
  }, [picking]);

  const unavailable =
    !send || connection !== "live" ? "Not connected" : stale ? "No signal from robot" : null;
  const isPending = (action: CommandAction) =>
    recent.some((c) => c.action === action && c.status === "pending");
  const run = (action: Exclude<CommandAction, "goto">) => send?.(robot.id, action);

  return (
    <div>
      <div className="mb-1.5 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
        Commands
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(["pause", "resume", "dock"] as const).map((action) => (
          <CommandButton
            key={action}
            onClick={() => run(action)}
            disabled={unavailable !== null || isPending(action)}
          >
            {ACTION_LABEL[action]}
          </CommandButton>
        ))}
        <CommandButton
          onClick={() => (picking ? cancelPicking() : startPicking(robot.id))}
          disabled={unavailable !== null || isPending("goto")}
          pressed={picking}
        >
          {picking ? "Cancel go to" : "Go to…"}
        </CommandButton>
      </div>

      {unavailable && (
        <p className="mt-2 text-xs text-slate-500">{unavailable}: commands are disabled.</p>
      )}
      {picking && (
        <p className="mt-2 rounded border border-sky-500/40 bg-sky-500/10 px-2 py-1.5 text-xs text-sky-200">
          Click a spot on the map to send {robot.name} there. Press Esc to cancel.
        </p>
      )}

      {/* Announced to screen readers as commands are sent and settle. */}
      <ul
        aria-live="polite"
        aria-label="Recent commands"
        className="mt-2 flex flex-col gap-1 text-xs"
      >
        {recent.map((command) => {
          const style = STATUS_STYLE[command.status];
          return (
            <li key={command.id} className={`flex gap-1.5 ${style.className}`}>
              <span
                aria-hidden="true"
                className={`w-3 text-center ${command.status === "pending" ? "animate-pulse" : ""}`}
              >
                {style.icon}
              </span>
              <span>{describe(command)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CommandButton({
  onClick,
  disabled,
  pressed,
  children,
}: {
  onClick: () => void;
  disabled: boolean;
  pressed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      className={`rounded border px-2 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-40 ${
        pressed
          ? "border-sky-400 bg-sky-500/20 text-sky-100"
          : "border-slate-700 bg-slate-800/60 text-slate-200 hover:bg-slate-700/60"
      }`}
    >
      {children}
    </button>
  );
}
