/** Radians (maths convention, y pointing down on screen) → compass-style 0–359°. */
export function formatHeading(radians: number): string {
  const degrees = Math.round((radians * 180) / Math.PI);
  return `${((degrees % 360) + 360) % 360}°`;
}

export function formatNumber(value: number, decimals: number): string {
  return value.toFixed(decimals);
}

/** "live" while fresh, then "4s ago" / "2m ago". */
export function formatSeen(msAgo: number): string {
  if (msAgo < 1500) return "live";
  const seconds = Math.round(msAgo / 1000);
  return seconds < 60 ? `${seconds}s ago` : `${Math.floor(seconds / 60)}m ago`;
}
