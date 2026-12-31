import type { GroupRow, GroupSpec } from '@airtable/contract';
import { isCollapsed, type Collapsed } from './useViewGroups';

// Lesson 48: a grouped grid is no longer "row i at i × row height". It is a list of LINES of different heights,
// drawn by the same virtualizer (only the lines on screen are in the DOM):
//   head  = a group's header (48, measured), one per level
//   row   = a record, by its index in the view (the same index the pages use: the rows are sorted by the levels
//           first, so group 1 = rows 0..count-1, group 2 = the next count rows, ...)
//   add   = the group's "+" row (31, like the + under the grid)
//   gap   = the space between two groups (9, measured: a 399-tall group, the next one 408 lower)
// Python comparison: a flat list of tagged tuples, built in one pass over the groups.
export const GROUP_HEAD = 48;
export const GROUP_ADD = 31;
export const GROUP_GAP = 9;

export type GroupHead = {
  kind: 'head';
  key: string; // the values from the outermost level down to this one (JSON): the collapse key
  level: number;
  levels: number; // how many levels there are (the innermost header has a line under it)
  fieldId: string;
  value: unknown;
  count: number;
  sums: Record<string, number | null>;
  collapsed: boolean;
  size: number;
};
export type LayoutLine =
  | GroupHead
  | { kind: 'row'; index: number; number: number; size: number } // number = 1.. inside its group (measured)
  | { kind: 'add'; cells: Record<string, unknown>; size: number }
  | { kind: 'gap'; size: number };

export type GroupLayout = {
  lines: LayoutLine[];
  rowLine: Int32Array; // record index → its line (-1 = inside a collapsed group)
};

// Two values in the same group? The server groups text case-insensitively and a multiple select by its first
// option (the sort's rules, sort-sql.ts), so they're compared the same way here.
function sameGroup(a: unknown, b: unknown) {
  const norm = (v: unknown) => {
    const first = Array.isArray(v) ? v[0] : v;
    return typeof first === 'string' ? first.toLowerCase() : JSON.stringify(first ?? null);
  };
  return norm(a) === norm(b);
}

function addSums(into: Record<string, number | null>, sums: Record<string, number | null>) {
  for (const [id, n] of Object.entries(sums)) {
    if (n !== null) into[id] = (into[id] ?? 0) + n;
    else if (!(id in into)) into[id] = null;
  }
}

export function buildGroupLayout(
  list: GroupRow[],
  levels: GroupSpec[],
  total: number,
  rowHeight: number,
  collapsed: Collapsed,
): GroupLayout {
  const depth = levels.length;
  const keyOf = (values: unknown[], level: number) => JSON.stringify(values.slice(0, level + 1));

  // Pass 1: the outer levels' counts and sums = the sums of their inner groups. A group of an outer level is a run
  // of consecutive inner groups with the same value on it, so `starts[g][level]` says whether group g starts a new
  // one there.
  const starts: boolean[][] = [];
  const heads = new Map<string, { count: number; sums: Record<string, number | null> }>(); // by key + position
  const runKeys: string[][] = [];
  list.forEach((g, i) => {
    const prev = list[i - 1];
    const row: boolean[] = [];
    const keys: string[] = [];
    for (let level = 0; level < depth; level++) {
      const fresh = !prev || row[level - 1] || !sameGroup(prev.values[level], g.values[level]);
      row.push(fresh);
      // the same values can come back later (an outer group of the same name elsewhere can't, but stay safe):
      // a run is told apart by where it starts
      keys.push(fresh ? `${i}:${keyOf(g.values, level)}` : runKeys[i - 1][level]);
      const head = heads.get(keys[level]) ?? { count: 0, sums: {} };
      head.count += g.count;
      addSums(head.sums, g.sums);
      heads.set(keys[level], head);
    }
    starts.push(row);
    runKeys.push(keys);
  });

  // Pass 2: the lines
  const lines: LayoutLine[] = [];
  const rowLine = new Int32Array(Math.max(total, 0)).fill(-1);
  let start = 0; // the first record index of the current group
  list.forEach((g, i) => {
    let hidden = false; // under a collapsed group
    let first = true;
    for (let level = 0; level < depth; level++) {
      const key = keyOf(g.values, level);
      const shut = isCollapsed(collapsed, key);
      if (starts[i][level] && !hidden) {
        if (first && lines.length) lines.push({ kind: 'gap', size: GROUP_GAP });
        first = false;
        const head = heads.get(runKeys[i][level])!;
        lines.push({
          kind: 'head',
          key,
          level,
          levels: depth,
          fieldId: levels[level].fieldId,
          value: g.values[level] ?? null,
          count: head.count,
          sums: head.sums,
          collapsed: shut,
          size: GROUP_HEAD,
        });
      }
      hidden ||= shut;
    }
    const end = Math.min(start + g.count, total);
    if (!hidden) {
      for (let index = start; index < end; index++) {
        rowLine[index] = lines.length;
        lines.push({ kind: 'row', index, number: index - start + 1, size: rowHeight });
      }
      const cells: Record<string, unknown> = {};
      levels.forEach((l, level) => (cells[l.fieldId] = g.values[level] ?? null));
      lines.push({ kind: 'add', cells, size: GROUP_ADD });
    }
    start += g.count;
  });
  // Rows past the last group (the list was cut at GROUP_ROWS_MAX, or the counts are a moment behind the pages):
  // drawn without a header, numbered on
  if (start < total) {
    if (lines.length) lines.push({ kind: 'gap', size: GROUP_GAP });
    for (let index = start; index < total; index++) {
      rowLine[index] = lines.length;
      lines.push({ kind: 'row', index, number: index - start + 1, size: rowHeight });
    }
  }
  return { lines, rowLine };
}
