import type { RobotState } from "@fleet/shared";
import { memo } from "react";
import type { ReactNode } from "react";
import { isStale, msSinceSeen } from "../store/stale";
import { useThrottledFleet } from "../store/use-throttled-fleet";
import { formatHeading, formatNumber, formatSeen } from "./format";

// Phase 1's plain live table. Phase 3 replaces it with the styled,
// virtualized fleet list; this one renders every row, which is fine at 50.

export function RobotTable() {
  const robots = useThrottledFleet((s) => s.robots);
  const clockOffset = useThrottledFleet((s) => s.clockOffset);
  // Re-read on every (throttled) render; the table already updates ~4×/s.
  // eslint-disable-next-line react-hooks/purity -- a render-time clock is intended here
  const now = Date.now();

  return (
    <table className="text-left text-sm tabular-nums">
      <thead className="text-slate-400">
        <tr>
          <Th>Name</Th>
          <Th>Status</Th>
          <Th>Task</Th>
          <Th align="right">X (m)</Th>
          <Th align="right">Y (m)</Th>
          <Th align="right">Heading</Th>
          <Th align="right">Battery</Th>
          <Th align="right">Speed (m/s)</Th>
          <Th>Last seen</Th>
        </tr>
      </thead>
      <tbody>
        {[...robots.values()].map((robot) => (
          <RobotRow
            key={robot.id}
            robot={robot}
            // Rounded to whole seconds so a row only re-renders when the text would change.
            seen={formatSeen(Math.floor(msSinceSeen(robot, clockOffset, now) / 1000) * 1000)}
            stale={isStale(robot, clockOffset, now)}
          />
        ))}
      </tbody>
    </table>
  );
}

// memo: the store keeps unchanged robots as the same object, so their rows skip rendering.
const RobotRow = memo(function RobotRow({
  robot,
  seen,
  stale,
}: {
  robot: RobotState;
  seen: string;
  stale: boolean;
}) {
  return (
    <tr className={stale ? "text-slate-500" : undefined}>
      <Td>{robot.name}</Td>
      <Td>{stale ? `${robot.status} (stale)` : robot.status}</Td>
      <Td>{robot.task}</Td>
      <Td align="right">{formatNumber(robot.x, 1)}</Td>
      <Td align="right">{formatNumber(robot.y, 1)}</Td>
      <Td align="right">{formatHeading(robot.heading)}</Td>
      <Td align="right">{formatNumber(robot.battery, 0)}%</Td>
      <Td align="right">{formatNumber(robot.speed, 2)}</Td>
      <Td>{seen}</Td>
    </tr>
  );
});

function Th({ children, align }: { children: string; align?: "right" }) {
  return (
    <th className={`px-2 py-1 font-medium ${align === "right" ? "text-right" : ""}`}>{children}</th>
  );
}

function Td({ children, align }: { children: ReactNode; align?: "right" }) {
  return <td className={`px-2 py-0.5 ${align === "right" ? "text-right" : ""}`}>{children}</td>;
}
