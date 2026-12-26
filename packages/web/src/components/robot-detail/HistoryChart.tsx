import { useEffect, useRef } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { fleetHistory } from "../../store/history";
import type { RobotSeries } from "../../store/history";

const CHART_HEIGHT = 96;
const AXIS_COLOR = "#64748b"; // slate-500
const GRID_COLOR = "#1e293b"; // slate-800
const AXIS_FONT = "10px ui-sans-serif, system-ui, sans-serif";
const X_TICKS = [-60, -45, -30, -15, 0];
const X_MIN = -60;

function setData(plot: uPlot, robotId: string, field: "battery" | "speed"): void {
  const series: RobotSeries | null = fleetHistory.series(robotId, Date.now());
  plot.setData([series?.x ?? [], series?.[field] ?? []]);
}

/**
 * A 60 s line chart for one robot. uPlot draws on its own canvas and is fed
 * straight from the history after every sample (4 Hz), so new data never
 * re-renders React. React only creates the chart and tells it which robot
 * to show.
 */
export function HistoryChart({
  robotId,
  field,
  label,
  color,
  yTicks,
  format,
}: {
  robotId: string;
  field: "battery" | "speed";
  label: string;
  color: string;
  /** Fixed y gridlines; the first and last are also the axis range. */
  yTicks: number[];
  format: (value: number) => string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const robotIdRef = useRef(robotId);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const plot = new uPlot(
      {
        width: container.clientWidth,
        height: CHART_HEIGHT,
        legend: { show: false },
        cursor: { show: false },
        scales: {
          // Fixed ranges: the chart shouldn't rescale as values wander.
          x: { time: false, range: [X_MIN, 0] },
          y: { range: [yTicks.at(0) ?? 0, yTicks.at(-1) ?? 1] },
        },
        axes: [
          {
            stroke: AXIS_COLOR,
            font: AXIS_FONT,
            size: 20,
            grid: { stroke: GRID_COLOR, width: 1 },
            ticks: { show: false },
            splits: () => X_TICKS,
            values: (_u, splits) => splits.map((v) => (v === 0 ? "now" : `${v}s`)),
          },
          {
            stroke: AXIS_COLOR,
            font: AXIS_FONT,
            size: 34,
            grid: { stroke: GRID_COLOR, width: 1 },
            ticks: { show: false },
            splits: () => yTicks,
            values: (_u, splits) => splits.map(format),
          },
        ],
        series: [
          {},
          // Gaps (null) stay gaps: they mean the robot wasn't heard from.
          { stroke: color, width: 1.5, fill: `${color}22`, points: { show: false } },
        ],
      },
      [[], []],
      container,
    );
    plotRef.current = plot;
    setData(plot, robotIdRef.current, field);

    const unsubscribe = fleetHistory.subscribe(() => setData(plot, robotIdRef.current, field));
    const resize = new ResizeObserver(() => {
      plot.setSize({ width: container.clientWidth, height: CHART_HEIGHT });
    });
    resize.observe(container);
    return () => {
      unsubscribe();
      resize.disconnect();
      plot.destroy();
      plotRef.current = null;
    };
  }, [field, color, yTicks, format]);

  // Switching robots: show the new robot's history now, not at the next sample.
  useEffect(() => {
    robotIdRef.current = robotId;
    if (plotRef.current) setData(plotRef.current, robotId, field);
  }, [robotId, field]);

  return (
    <figure className="m-0">
      <figcaption className="mb-1 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
        {label} <span className="font-normal normal-case text-slate-500">· last 60 s</span>
      </figcaption>
      <div ref={containerRef} role="img" aria-label={`${label} over the last 60 seconds`} />
    </figure>
  );
}
