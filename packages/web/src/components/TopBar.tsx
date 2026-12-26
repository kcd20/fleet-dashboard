import type { ReactNode } from "react";
import { ChaosBadge } from "./ChaosBadge";
import { ConnectionBadge } from "./ConnectionBadge";
import { DemoBadge } from "./DemoBadge";
import { FleetSummary } from "./FleetSummary";

/** `tools` is an optional slot beside the connection badge (the dev menu). */
export function TopBar({ tools }: { tools?: ReactNode }) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-8 border-b border-slate-800 bg-slate-950 px-4">
      <div className="flex items-center gap-2">
        <span
          className="grid size-6 place-items-center rounded-md bg-sky-500/15 text-sky-300"
          aria-hidden="true"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor">
            <circle cx="8" cy="8" r="4" />
            <rect x="7.25" y="1" width="1.5" height="4" rx="0.75" />
          </svg>
        </span>
        <h1 className="text-sm font-semibold tracking-wide text-slate-100">Fleet Ops</h1>
      </div>
      <FleetSummary />
      <div className="ml-auto flex items-center gap-3">
        {tools}
        <DemoBadge />
        <ChaosBadge />
        <ConnectionBadge />
      </div>
    </header>
  );
}
