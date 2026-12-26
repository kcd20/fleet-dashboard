import type { RobotState, RobotStatus } from "@fleet/shared";
import { isStale } from "../../store/stale";

/** "offline" here includes stale robots, matching the top bar's counts. */
export type StatusFilter = "all" | RobotStatus;
export type SortKey = "name" | "battery" | "status";
export type SortDir = "asc" | "desc";

export interface ListOptions {
  status: StatusFilter;
  query: string;
  sortKey: SortKey;
  sortDir: SortDir;
}

export interface ListRow {
  robot: RobotState;
  stale: boolean;
  /** What the row shows: stale robots read as offline. */
  status: RobotStatus;
}

export const DEFAULT_LIST_OPTIONS: ListOptions = {
  status: "all",
  query: "",
  sortKey: "name",
  sortDir: "asc",
};

/** Problems first when sorting by status, so an operator sees them at the top. */
const STATUS_RANK: Record<RobotStatus, number> = {
  error: 0,
  offline: 1,
  charging: 2,
  idle: 3,
  moving: 4,
};

// Natural order, so "R-2" sorts before "R-10" even without zero padding.
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Filters and sorts the fleet for the list. Pure, so it is tested without React. */
export function buildRows(
  robots: Iterable<RobotState>,
  options: ListOptions,
  clockOffset: number,
  now: number,
): ListRow[] {
  const query = options.query.trim().toLowerCase();
  const rows: ListRow[] = [];
  for (const robot of robots) {
    const stale = isStale(robot, clockOffset, now);
    const status = stale ? "offline" : robot.status;
    if (options.status !== "all" && status !== options.status) continue;
    if (query && !matches(robot, query)) continue;
    rows.push({ robot, stale, status });
  }

  const dir = options.sortDir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    let diff = 0;
    if (options.sortKey === "battery") diff = a.robot.battery - b.robot.battery;
    else if (options.sortKey === "status") diff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    // Name breaks ties (always ascending), so equal rows don't shuffle between refreshes.
    return (
      diff * dir ||
      (options.sortKey === "name" ? dir : 1) * collator.compare(a.robot.name, b.robot.name)
    );
  });
  return rows;
}

/** Search matches the name or the task, e.g. "bay 12" finds robots heading there. */
function matches(robot: RobotState, query: string): boolean {
  return (
    robot.name.toLowerCase().includes(query) || (robot.task ?? "").toLowerCase().includes(query)
  );
}
