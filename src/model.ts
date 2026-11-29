export interface Pos {
  x: number; // evolution, 0 (genesis) .. 1 (commodity)
  y: number; // value chain, 0 (visible, top) .. 1 (invisible, bottom)
}
export interface Point extends Pos {
  id: string;
  label: string;
}
export interface Link {
  id: string;
  from: string;
  to: string;
}
export interface Group {
  id: string;
  label: string;
  color: string;
  pointIds: string[];
}
/** One evolution step: the set of points moved together, with their new positions. */
export interface Step {
  id: string;
  moves: Record<string, Pos>;
}
export interface WMap {
  id: string;
  name: string;
  points: Point[];
  links: Link[];
  groups: Group[];
  steps: Step[];
}

export const GROUP_COLORS = ['#f6c453', '#8fd3f4', '#a8e6a1', '#f4a6a6', '#cdb4f6', '#c8c8c8'];

export const uid = (): string => Math.random().toString(36).slice(2, 10);
export const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

export function newMap(name: string): WMap {
  return { id: uid(), name, points: [], links: [], groups: [], steps: [] };
}

/** Step index 0 is the original map; index k is the map after k evolution steps. */
export function positionAt(map: WMap, point: Point, stepIdx: number): Pos {
  let pos: Pos = { x: point.x, y: point.y };
  for (let i = 0; i < stepIdx && i < map.steps.length; i++) {
    const move = map.steps[i].moves[point.id];
    if (move) pos = move;
  }
  return pos;
}

export function stepLabel(stepIdx: number): string {
  return stepIdx === 0 ? 'Original' : `Step ${stepIdx}`;
}

export function removePoint(map: WMap, id: string): void {
  map.points = map.points.filter((p) => p.id !== id);
  map.links = map.links.filter((l) => l.from !== id && l.to !== id);
  for (const g of map.groups) g.pointIds = g.pointIds.filter((pid) => pid !== id);
  map.groups = map.groups.filter((g) => g.pointIds.length > 0);
  for (const s of map.steps) delete s.moves[id];
}

/** Andrew's monotone chain. Returns the hull in order; fewer than 3 points come back as-is. */
export function convexHull(pts: Pos[]): Pos[] {
  if (pts.length < 3) return pts.slice();
  const sorted = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Pos, a: Pos, b: Pos) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const build = (list: Pos[]): Pos[] => {
    const out: Pos[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...build(sorted), ...build(sorted.slice().reverse())];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isPos = (v: unknown): v is Pos => isObj(v) && typeof v.x === 'number' && typeof v.y === 'number';

/** Structural check for data read from localStorage or an imported file. */
export function isMap(v: unknown): v is WMap {
  if (!isObj(v) || typeof v.id !== 'string' || typeof v.name !== 'string') return false;
  const { points, links, groups, steps } = v;
  if (!Array.isArray(points) || !Array.isArray(links) || !Array.isArray(groups) || !Array.isArray(steps)) {
    return false;
  }
  return (
    points.every((p) => isObj(p) && isPos(p) && typeof p.id === 'string') &&
    links.every((l) => isObj(l) && typeof l.from === 'string' && typeof l.to === 'string') &&
    groups.every((g) => isObj(g) && Array.isArray(g.pointIds) && typeof g.color === 'string') &&
    steps.every((s) => isObj(s) && isObj(s.moves) && Object.values(s.moves).every(isPos))
  );
}
