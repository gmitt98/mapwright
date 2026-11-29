export interface Pos {
  x: number; // evolution, 0 (genesis) .. 1 (commodity)
  y: number; // value chain, 0 (visible, top) .. 1 (invisible, bottom)
}
export interface Point extends Pos {
  id: string;
  label: string;
  kind?: 'anchor' | 'submap';
  /** How the component will be delivered. */
  method?: 'build' | 'buy' | 'outsource';
  /** For a submap: the map this component stands for. */
  submapId?: string;
  /** For a pipeline variant: the parent component. It shares the parent's height on the map. */
  pipelineOf?: string;
  inertia?: boolean;
  /** Label offset from the point, in map units. Absent = the default position. */
  labelAt?: Pos;
  /** Step in which the point first appears. Absent = it is on the original map. */
  bornStepId?: string;
  /** Step from which the point is gone. */
  goneStepId?: string;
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
  /** How far the user dragged the label from its default spot above the group. */
  labelAt?: Pos;
  /** Label text colour. Absent = black. */
  labelColor?: string;
}
/** One evolution step: the set of points moved together, with their new positions. */
export interface Step {
  id: string;
  name?: string;
  moves: Record<string, Pos>;
}
/** Free text on the map. Belongs to one step (null = the original map) and shows only there. */
export interface Note extends Pos {
  id: string;
  text: string;
  stepId: string | null;
  /** Text colour. Absent = the default dark grey. */
  color?: string;
  /** Background colour. Absent = none. */
  bg?: string;
}
export interface WMap {
  id: string;
  name: string;
  points: Point[];
  links: Link[];
  groups: Group[];
  steps: Step[];
  notes: Note[];
  baseName?: string;
}

export const NOTE_TEXT_COLORS = ['#333333', '#d62828', '#1a73e8', '#2e7d32', '#ffffff'];
export const NOTE_BG_COLORS = ['#fff3b0', '#d6ecfa', '#dff3dc', '#fbdada', '#eeeeee', '#222222'];
export const GROUP_COLORS = ['#f6c453', '#8fd3f4', '#a8e6a1', '#f4a6a6', '#cdb4f6', '#c8c8c8'];

export const uid = (): string => Math.random().toString(36).slice(2, 10);
export const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

export function newMap(name: string): WMap {
  return { id: uid(), name, points: [], links: [], groups: [], steps: [], notes: [] };
}

/** Step index 0 is the original map; index k is the map after k evolution steps. */
export function positionAt(map: WMap, point: Point, stepIdx: number): Pos {
  let pos: Pos = { x: point.x, y: point.y };
  for (let i = 0; i < stepIdx && i < map.steps.length; i++) {
    const move = map.steps[i].moves[point.id];
    if (move) pos = move;
  }
  // A pipeline variant only has its own evolution; its height follows the parent.
  const parent = point.pipelineOf ? map.points.find((p) => p.id === point.pipelineOf) : undefined;
  if (parent && !parent.pipelineOf) pos = { x: pos.x, y: positionAt(map, parent, stepIdx).y };
  return pos;
}

export function variantsOf(map: WMap, parentId: string): Point[] {
  return map.points.filter((p) => p.pipelineOf === parentId);
}

const stepNumber = (map: WMap, stepId: string | undefined): number =>
  stepId ? map.steps.findIndex((s) => s.id === stepId) + 1 : 0;

/** Index of the step in which a point is removed, or Infinity if it never is. */
export function goneAt(map: WMap, point: Point): number {
  return stepNumber(map, point.goneStepId) || Infinity;
}

export function visibleAt(map: WMap, point: Point, stepIdx: number): boolean {
  return stepNumber(map, point.bornStepId) <= stepIdx && stepIdx < goneAt(map, point);
}

export function pointsAt(map: WMap, stepIdx: number): Point[] {
  return map.points.filter((p) => visibleAt(map, p, stepIdx));
}

export function isNewAt(map: WMap, point: Point, stepIdx: number): boolean {
  return stepIdx > 0 && stepNumber(map, point.bornStepId) === stepIdx;
}

export function defaultStepLabel(stepIdx: number): string {
  return stepIdx === 0 ? 'Original' : `Step ${stepIdx}`;
}

export function stepLabel(map: WMap, stepIdx: number): string {
  const name = stepIdx === 0 ? map.baseName : map.steps[stepIdx - 1]?.name;
  return name || defaultStepLabel(stepIdx);
}

export function renameStep(map: WMap, stepIdx: number, name: string): void {
  const value = name && name !== defaultStepLabel(stepIdx) ? name : undefined;
  if (stepIdx === 0) map.baseName = value;
  else if (map.steps[stepIdx - 1]) map.steps[stepIdx - 1].name = value;
}

export function stepIdAt(map: WMap, stepIdx: number): string | null {
  return map.steps[stepIdx - 1]?.id ?? null;
}

export function notesAt(map: WMap, stepIdx: number): Note[] {
  const stepId = stepIdAt(map, stepIdx);
  return map.notes.filter((n) => n.stepId === stepId);
}

export function removeStep(map: WMap, stepIdx: number): void {
  const [removed] = map.steps.splice(stepIdx - 1, 1);
  if (!removed) return;
  map.notes = map.notes.filter((n) => n.stepId !== removed.id);
  // Points the step introduced go with it; points it removed come back.
  for (const p of map.points.filter((point) => point.bornStepId === removed.id)) removePoint(map, p.id);
  for (const p of map.points) if (p.goneStepId === removed.id) delete p.goneStepId;
}

/**
 * Deleting on the original map, or in the step that introduced the point, removes it
 * everywhere. Deleting in a later step only removes it from that step onward.
 */
export function removePointAt(map: WMap, id: string, stepIdx: number): void {
  const point = map.points.find((p) => p.id === id);
  const step = map.steps[stepIdx - 1];
  if (!point) return;
  if (!step || point.bornStepId === step.id) {
    removePoint(map, id);
    return;
  }
  point.goneStepId = step.id;
  for (const later of map.steps.slice(stepIdx - 1)) delete later.moves[id];
}

export function removePoint(map: WMap, id: string): void {
  // Variants of a deleted pipeline become ordinary components where they stand.
  for (const v of variantsOf(map, id)) {
    v.y = positionAt(map, v, 0).y;
    delete v.pipelineOf;
  }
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

/** Keeps the valid maps from stored or imported data, filling in fields older saves lack. */
export function adoptMaps(list: unknown[]): WMap[] {
  const maps = list.filter(isMap);
  for (const m of maps) {
    const notes: unknown = m.notes;
    m.notes = Array.isArray(notes)
      ? notes.filter((n): n is Note => isObj(n) && isPos(n) && typeof n.text === 'string' && typeof n.id === 'string')
      : [];
    // Earlier versions recorded a move when a component was dragged in the step that
    // introduced it. Fold that into its starting position.
    for (const p of m.points) {
      const born = m.steps.find((s) => s.id === p.bornStepId);
      const move = born?.moves[p.id];
      if (born && move) {
        Object.assign(p, move);
        delete born.moves[p.id];
      }
    }
  }
  return maps;
}

function isMap(v: unknown): v is WMap {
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
