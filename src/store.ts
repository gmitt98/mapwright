import { adoptMaps, newMap, uid, type WMap } from './model';

const KEY = 'mapwright.v1';

export type Mode = 'select' | 'add' | 'connect' | 'note';
export interface Selection {
  points: string[];
  link: string | null;
  group: string | null;
  note: string | null;
}
export interface Ui {
  mode: Mode;
  step: number; // 0 = original
  compare: boolean;
  /** Step shown beside the current one when comparing. 0 = the original. */
  compareWith: number;
  sel: Selection;
  connectFrom: string | null;
}

interface Persisted {
  maps: WMap[];
  activeId: string | null;
}

export const state: Persisted = { maps: [], activeId: null };
export const ui: Ui = {
  mode: 'select',
  step: 0,
  compare: false,
  compareWith: 0,
  sel: { points: [], link: null, group: null, note: null },
  connectFrom: null,
};

export const emptySel = (): Selection => ({ points: [], link: null, group: null, note: null });

const listeners: Array<() => void> = [];
export function subscribe(fn: () => void): void {
  listeners.push(fn);
}
export function notify(): void {
  for (const fn of listeners) fn();
}

export function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the app keeps working for this session.
  }
}

// Undo history: snapshots of the saved state, kept for this session only.
const HISTORY_LIMIT = 100;
const past: string[] = [];
const future: string[] = [];
let lastTag = '';
/** Bumped whenever undo or redo replaces the map objects, so panels rebuild. */
export let revision = 0;

/** Records the current state as an undo point. Call before changing map data. */
export function checkpoint(): void {
  past.push(JSON.stringify(state));
  if (past.length > HISTORY_LIMIT) past.shift();
  future.length = 0;
  lastTag = '';
}

/** Ends a run of same-tag changes, so the next one starts a new undo point. */
export const endUndoGroup = (): void => {
  lastTag = '';
};

export const canUndo = (): boolean => past.length > 0;
export const canRedo = (): boolean => future.length > 0;

function restore(from: string[], to: string[]): void {
  const snapshot = from.pop();
  if (!snapshot) return;
  to.push(JSON.stringify(state));
  Object.assign(state, JSON.parse(snapshot) as Persisted);
  lastTag = '';
  revision++;
  ui.sel = emptySel();
  ui.connectFrom = null;
  ui.step = Math.min(ui.step, activeMap()?.steps.length ?? 0);
  save();
  notify();
}
export const undo = (): void => restore(past, future);
export const redo = (): void => restore(future, past);

/**
 * Change map data, persist it, and redraw. Consecutive changes with the same tag
 * (typing in one field) share a single undo point.
 */
export function mutate(fn: () => void, tag = ''): void {
  if (!tag || tag !== lastTag) checkpoint();
  lastTag = tag;
  fn();
  save();
  notify();
}

/** Change map data and redraw without persisting (used mid-drag; call save() at the end). */
export function touch(fn: () => void): void {
  fn();
  notify();
}

export function setUi(patch: Partial<Ui>): void {
  Object.assign(ui, patch);
  notify();
}

export function activeMap(): WMap | undefined {
  return state.maps.find((m) => m.id === state.activeId);
}

export function load(): void {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      const p = parsed as Partial<Persisted>;
      if (Array.isArray(p.maps)) state.maps = adoptMaps(p.maps);
      if (typeof p.activeId === 'string') state.activeId = p.activeId;
    }
  } catch {
    // Unreadable storage: start fresh.
  }
  if (state.maps.length === 0) state.maps.push(newMap('Untitled map'));
  if (!activeMap()) state.activeId = state.maps[0].id;
}

function resetView(): void {
  Object.assign(ui, { mode: 'select', step: 0, compare: false, compareWith: 0, sel: emptySel(), connectFrom: null });
}

export function selectMap(id: string): void {
  state.activeId = id;
  resetView();
  save();
  notify();
}

/** Adds a ready-made map (for example an import) and opens it at the given step. */
export function addMap(map: WMap, step = 0): void {
  checkpoint();
  state.maps.push(map);
  selectMap(map.id);
  setUi({ step });
}

export function createMap(): void {
  const map = newMap('Untitled map');
  checkpoint();
  state.maps.push(map);
  selectMap(map.id);
}

export function duplicateMap(id: string): void {
  const source = state.maps.find((m) => m.id === id);
  if (!source) return;
  checkpoint();
  const copy = JSON.parse(JSON.stringify(source)) as WMap;
  copy.id = uid();
  copy.name = `${source.name} copy`;
  state.maps.splice(state.maps.indexOf(source) + 1, 0, copy);
  selectMap(copy.id);
}

export function deleteMap(id: string): void {
  checkpoint();
  state.maps = state.maps.filter((m) => m.id !== id);
  if (state.maps.length === 0) state.maps.push(newMap('Untitled map'));
  selectMap(activeMap()?.id ?? state.maps[0].id);
}

export function exportJson(): string {
  return JSON.stringify({ app: 'mapwright', version: 1, maps: state.maps }, null, 2);
}

/** Adds the maps from an exported file. Returns how many were imported. */
export function importJson(text: string): number {
  const parsed: unknown = JSON.parse(text);
  const list: unknown =
    parsed && typeof parsed === 'object' && 'maps' in parsed ? (parsed as { maps: unknown }).maps : parsed;
  const maps = adoptMaps(Array.isArray(list) ? list : [list]);
  if (maps.length > 0) checkpoint();
  for (const m of maps) {
    if (state.maps.some((existing) => existing.id === m.id)) m.id = uid();
    state.maps.push(m);
  }
  if (maps.length > 0) selectMap(maps[0].id);
  return maps.length;
}
