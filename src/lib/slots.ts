/** Minutes after midnight for "17:30". */
export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** "17:30" for the minutes after midnight, and 23:59 at most. */
export function clockOf(value: number) {
  const at = Math.min(Math.max(value, 0), 24 * 60 - 1);
  return [Math.floor(at / 60), at % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

interface Slot {
  from: string;
  to: string;
}
export const meet = (a: Slot, b: Slot) => a.from < b.to && b.from < a.to;

/** Puts what happens at the same time side by side: which column, and out of how many. */
export function sideBySide<T extends Slot>(
  slots: T[],
): (T & { column: number; columns: number })[] {
  const sorted = [...slots].sort(
    (a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to),
  );
  const placed: (T & { column: number; columns: number })[] = [];
  let group: typeof placed = [];
  let until = '';
  const close = () => {
    const columns = Math.max(0, ...group.map(({ column }) => column + 1));
    for (const slot of group) slot.columns = columns;
    placed.push(...group);
    group = [];
    until = '';
  };
  for (const slot of sorted) {
    if (group.length && slot.from >= until) close();
    let column = 0;
    while (group.some((other) => other.column === column && meet(other, slot))) column++;
    group.push({ ...slot, column, columns: 1 });
    if (slot.to > until) until = slot.to;
  }
  close();
  return placed;
}
