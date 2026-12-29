/**
 * Finds the attended count and session count that round to `percent`, using as many of
 * `available` sessions as possible. The screens show rounded percentages, and the app
 * computes them from attendance rows, so the rows have to produce the same number.
 */
export function attendanceFor(
  percent: number,
  available: number,
): { attended: number; total: number } {
  for (let total = available; total > 0; total--) {
    const attended = Math.round((percent * total) / 100);
    if (Math.round((attended / total) * 100) === percent) return { attended, total };
  }
  throw new RangeError(`No attendance count rounds to ${percent}%`);
}
