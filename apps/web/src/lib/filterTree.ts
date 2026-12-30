import { isGroup, type FilterNode } from '@airtable/contract';

// Lesson 47b: edits of the filter tree. Each function returns a NEW list: React state is never changed in place.
// ROOT = the top list (its and/or lives on the filter itself, not on a group).
// Python comparison: recursive functions over nested lists of dicts that build copies.
export const ROOT = 'root';

export function findNode(nodes: readonly FilterNode[], id: string): FilterNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (isGroup(n)) {
      const inner = findNode(n.conditions, id);
      if (inner) return inner;
    }
  }
  return undefined;
}

export function updateNode(nodes: FilterNode[], id: string, fn: (n: FilterNode) => FilterNode): FilterNode[] {
  return nodes.map((n): FilterNode => (n.id === id ? fn(n) : isGroup(n) ? { ...n, conditions: updateNode(n.conditions, id, fn) } : n));
}

export function removeNode(nodes: FilterNode[], id: string): FilterNode[] {
  return nodes.flatMap((n): FilterNode[] =>
    n.id === id ? [] : isGroup(n) ? [{ ...n, conditions: removeNode(n.conditions, id) }] : [n],
  );
}

// The list a parent id points at (ROOT or a group's id), changed by fn
export function updateList(
  nodes: FilterNode[],
  parentId: string,
  fn: (list: FilterNode[]) => FilterNode[],
): FilterNode[] {
  if (parentId === ROOT) return fn(nodes);
  return updateNode(nodes, parentId, (g) => (isGroup(g) ? { ...g, conditions: fn(g.conditions) } : g));
}

// One item moved from one place to another (the others close up)
export function move<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

// How deep a group's own list is: 2 for a group in the top list, 3 for a group inside that one
export function depthOf(nodes: readonly FilterNode[], id: string, depth = 2): number | undefined {
  for (const n of nodes) {
    if (!isGroup(n)) continue;
    if (n.id === id) return depth;
    const inner = depthOf(n.conditions, id, depth + 1);
    if (inner !== undefined) return inner;
  }
  return undefined;
}