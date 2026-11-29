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

/** Change map data, persist it, and redraw. */
export function mutate(fn: () => void): void {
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
  Object.assign(ui, { mode: 'select', step: 0, compare: false, sel: emptySel(), connectFrom: null });
}

export function selectMap(id: string): void {
  state.activeId = id;
  resetView();
  save();
  notify();
}

/** Adds a ready-made map (for example an import) and opens it at the given step. */
export function addMap(map: WMap, step = 0): void {
  state.maps.push(map);
  selectMap(map.id);
  setUi({ step });
}

export function createMap(): void {
  const map = newMap('Untitled map');
  state.maps.push(map);
  selectMap(map.id);
}

export function deleteMap(id: string): void {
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
  for (const m of maps) {
    if (state.maps.some((existing) => existing.id === m.id)) m.id = uid();
    state.maps.push(m);
  }
  if (maps.length > 0) selectMap(maps[0].id);
  return maps.length;
}
