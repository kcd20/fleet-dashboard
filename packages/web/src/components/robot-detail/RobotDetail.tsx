import type { RobotState } from "@fleet/shared";
import { STATUS_COLORS } from "../../map/colors";
import { useSelection } from "../../store/selection-store";
import { isStale, msSinceSeen } from "../../store/stale";
import { useThrottledFleet } from "../../store/use-throttled-fleet";
import { formatHeading, formatNumber, formatSeen } from "../format";
import { batteryColor, STATUS_LABEL } from "../status";
import { HistoryChart } from "./HistoryChart";
import { RobotCommands } from "./RobotCommands";

// Module-level so the charts' props stay stable and uPlot is only built once.
const BATTERY_TICKS = [0, 50, 100];
const SPEED_TICKS = [0, 1, 2];
const formatPercent = (v: number) => `${v}%`;
const formatSpeed = (v: number) => `${v}`;

/** The drawer for the selected robot; renders nothing when no robot is selected. */
export function RobotDetail() {
  const selectedId = useSelection((s) => s.selectedId);
  if (!selectedId) return null;
  // Keyed so switching robots starts from fresh state instead of showing the old robot for a tick.
  return <RobotDetailPanel key={selectedId} id={selectedId} />;
}

function RobotDetailPanel({ id }: { id: string }) {
  const { robot, clockOffset, now } = useThrottledFleet((s) => ({
    robot: s.robots.get(id),
    clockOffset: s.clockOffset,
    now: Date.now(),
  }));
  const close = () => useSelection.getState().select(null);

  return (
    <section
      aria-label={robot ? `${robot.name} details` : "Robot details"}
      className="flex max-h-full w-80 flex-col overflow-y-auto rounded-lg border border-slate-700 bg-slate-900/95 shadow-xl backdrop-blur"
    >
      {robot ? (
        <Details
          robot={robot}
          stale={isStale(robot, clockOffset, now)}
          seenMsAgo={msSinceSeen(robot, clockOffset, now)}
          onClose={close}
        />
      ) : (
        <div className="flex items-center justify-between p-4 text-sm text-slate-400">
          This robot is no longer in the fleet.
          <CloseButton onClose={close} />
        </div>
      )}
    </section>
  );
}

function Details({
  robot,
  stale,
  seenMsAgo,
  onClose,
}: {
  robot: RobotState;
  stale: boolean;
  seenMsAgo: number;
  onClose: () => void;
}) {
  const battery = Math.max(0, Math.min(100, robot.battery));
  return (
    <>
      <header className="flex items-center gap-2 border-b border-slate-800 px-4 py-3">
        <span
          className={`size-2.5 shrink-0 rounded-full ${stale ? "border border-slate-500" : ""}`}
          style={stale ? undefined : { backgroundColor: STATUS_COLORS[robot.status] }}
          aria-hidden="true"
        />
        <h2 className="text-sm font-semibold text-slate-100">{robot.name}</h2>
        <span className={`text-xs ${robot.status === "error" ? "text-red-300" : "text-slate-400"}`}>
          {stale ? "No signal" : STATUS_LABEL[robot.status]}
        </span>
        <CloseButton onClose={onClose} />
      </header>

      <div className="flex flex-col gap-4 p-4">
        <div>
          <div className="text-[11px] font-medium tracking-wide text-slate-400 uppercase">Task</div>
          <div className="mt-0.5 text-sm text-slate-200">{robot.task || "None"}</div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <Field label="Battery">
            <span className="flex items-center gap-2">
              <span
                className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-800"
                aria-hidden="true"
              >
                <span
                  className={`block h-full ${batteryColor(battery)}`}
                  style={{ width: `${battery}%` }}
                />
              </span>
              {Math.round(robot.battery)}%
            </span>
          </Field>
          <Field label="Speed">{formatNumber(robot.speed, 1)} m/s</Field>
          <Field label="Position">
            {formatNumber(robot.x, 1)}, {formatNumber(robot.y, 1)} m
          </Field>
          <Field label="Heading">{formatHeading(robot.heading)}</Field>
          <Field label="Last seen">
            <span className={stale ? "text-amber-300" : undefined}>{formatSeen(seenMsAgo)}</span>
          </Field>
        </dl>

        <RobotCommands robot={robot} stale={stale} />

        <HistoryChart
          robotId={robot.id}
          field="battery"
          label="Battery"
          color="#34d399"
          yTicks={BATTERY_TICKS}
          format={formatPercent}
        />
        <HistoryChart
          robotId={robot.id}
          field="speed"
          label="Speed (m/s)"
          color="#38bdf8"
          yTicks={SPEED_TICKS}
          format={formatSpeed}
        />
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-medium tracking-wide text-slate-400 uppercase">{label}</dt>
      <dd className="mt-0.5 tabular-nums text-slate-200">{children}</dd>
    </div>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close details"
      className="ml-auto rounded px-1.5 text-lg leading-none text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-sky-400"
    >
      ×
    </button>
  );
}
