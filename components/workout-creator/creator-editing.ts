import { MAX_GROUP_DEPTH, type CreatorNode } from '@/lib/workout-creator/tree';

export type Destination = { parent: number[]; index: number };

export function listAt(items: CreatorNode[], path: number[]): CreatorNode[] | undefined {
  let list = items;
  for (const index of path) {
    const item = list[index];
    if (item?.kind !== 'repeat') return undefined;
    list = item.items;
  }
  return list;
}

export function nodeAt(items: CreatorNode[], path: number[]) {
  return listAt(items, path.slice(0, -1))?.[path.at(-1) ?? -1];
}

export function groupDepth(node: CreatorNode): number {
  return node.kind === 'step' ? 0 : 1 + Math.max(0, ...node.items.map(groupDepth));
}

export function canPlace(node: CreatorNode, parent: number[]) {
  return parent.length + groupDepth(node) <= MAX_GROUP_DEPTH;
}

export function moveNode(items: CreatorNode[], from: number[], to: Destination) {
  const fromParent = from.slice(0, -1);
  const index = from.at(-1)!;
  const fromList = listAt(items, fromParent);
  const toList = listAt(items, to.parent);
  const node = fromList?.[index];
  if (!node || !toList || !canPlace(node, to.parent) || from.every((part, i) => to.parent[i] === part)) return null;
  const insert = toList === fromList && to.index > index ? to.index - 1 : to.index;
  if (toList === fromList && insert === index) return null;
  fromList.splice(index, 1);
  toList.splice(insert, 0, node);
  return findPath(items, node);
}

function findPath(items: CreatorNode[], target: CreatorNode, parent: number[] = []): number[] | null {
  for (const [index, node] of items.entries()) {
    const path = [...parent, index];
    if (node === target) return path;
    if (node.kind === 'repeat') {
      const child = findPath(node.items, target, path);
      if (child) return child;
    }
  }
  return null;
}
