type FrameInterval = {
  start: number;
  end: number;
  startOffset?: number;
  endOffset?: number;
};

/** Min-heap of available row numbers. Prefer the first row whenever it is free. */
function release(free: number[], row: number) {
  let i = free.length;
  while (i > 0) {
    const parent = Math.floor((i - 1) / 2);
    if (free[parent]! < row) break;
    free[i] = free[parent]!;
    i = parent;
  }
  free[i] = row;
}

function takeFirst(free: number[]) {
  const first = free[0]!;
  const last = free.pop()!;
  if (!free.length) return first;
  let i = 0;
  while (2 * i + 1 < free.length) {
    let child = 2 * i + 1;
    if (child + 1 < free.length && free[child + 1]! < free[child]!) child++;
    if (last <= free[child]!) break;
    free[i] = free[child]!;
    i = child;
  }
  free[i] = last;
  return first;
}

/** Keep the source order for compositing and pointer capture. Only the vertical slot changes. */
export function timedTextSlots(entries: readonly { id: string; start: number; end: number }[]) {
  const lanes = allocateTimedTextRows(entries);
  const positions = new Map<string, number>();
  lanes.forEach((lane, index) => lane.forEach(entry => positions.set(entry.id, index)));
  return { positions, count: lanes.length };
}

/** Entries are returned by reference in chronological order.
 * Input order breaks start ties. End frames are exclusive. O(n log n) time.
 * The caller owns parsing, source precision, review and project changes.
 */
export function allocateTimedTextRows<T extends FrameInterval>(entries: readonly T[]): T[][] {
  for (const [index, item] of entries.entries()) {
    if (!Number.isSafeInteger(item.start) || !Number.isSafeInteger(item.end) ||
        item.start < 0 || item.end <= item.start ||
        (item.startOffset ?? 0) !== 0 || (item.endOffset ?? 0) !== 0) {
      throw new RangeError(`Entry ${index + 1} needs a positive interval on whole frames.`);
    }
  }

  const rows: T[][] = [];
  const starts = entries.map(item => ({ item, row: -1 }));
  const ends = [...starts].sort((a, b) => a.item.end - b.item.end);
  starts.sort((a, b) => a.item.start - b.item.start);
  const free: number[] = [];
  let ended = 0;
  for (const entry of starts) {
    // Positive durations guarantee each ending entry already has a row.
    while (ended < ends.length && ends[ended]!.item.end <= entry.item.start) {
      release(free, ends[ended++]!.row);
    }
    // A new row is necessary only when every existing row is occupied.
    entry.row = free.length ? takeFirst(free) : rows.length;
    if (entry.row === rows.length) rows.push([]);
    rows[entry.row]!.push(entry.item);
  }
  return rows;
}
