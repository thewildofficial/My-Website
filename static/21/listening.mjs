// Merge actual playback intervals. Seeking and replaying cannot inflate coverage.
export function addInterval(intervals, start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return intervals;
  const sorted = [...intervals, [Math.max(0, start), end]].sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of sorted) {
    const last = merged.at(-1);
    if (last && interval[0] <= last[1] + 0.01) last[1] = Math.max(last[1], interval[1]);
    else merged.push([...interval]);
  }
  return merged;
}
export function coveredSeconds(intervals) {
  return intervals.reduce((sum, [start, end]) => sum + end - start, 0);
}
export function minuteCoverage(intervals, minute) {
  const start = minute * 60;
  return intervals.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, start + 60) - Math.max(a, start)), 0);
}
export function cueAt(cues, time) {
  let lo = 0, hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (cues[mid].start > time) hi = mid - 1;
    else if (cues[mid].end <= time) lo = mid + 1;
    else return mid;
  }
  return -1;
}
