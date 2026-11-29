// The toolbar that floats over whatever is selected on the map.
import { focusLabel, h } from './dom';
import { editNote, editPointLabel } from './interact';
import {
  clamp01, GROUP_COLORS, goneAt, NOTE_BG_COLORS, NOTE_TEXT_COLORS, positionAt, removePointAt, stepIdAt, stepLabel, uid, visibleAt, type Group, type Note, type Point, type Pos, type WMap,
} from './model';
import { openMenu, toast } from './popups';
import { labelStart, pxAt, toPx } from './render';
import { activeMap, emptySel, endUndoGroup, mutate, revision, selectMap, state, ui } from './store';

let lastKey = '';

/** Removes whatever is selected. Deleting a group only removes the grouping. */
export function deleteSelection(): void {
  const map = activeMap();
  if (!map) return;
  const { points, link, group, note } = ui.sel;
  if (points.length === 0 && !link && !group && !note) return;
  const first = map.points.find((p) => p.id === points[0]);
  const what =
    points.length > 1 ? `${points.length} components` : first ? first.label || 'Component' : link ? 'Link' : group ? 'Group' : 'Note';
  mutate(() => {
    for (const id of points) removePointAt(map, id, ui.step);
    if (link) map.links = map.links.filter((l) => l.id !== link);
    if (group) map.groups = map.groups.filter((g) => g.id !== group);
    if (note) map.notes = map.notes.filter((n) => n.id !== note);
    ui.sel = emptySel();
  });
  toast(`${what} ${group ? 'ungrouped' : 'deleted'}`);
}

const btn = (text: string, onclick: () => void, className = ''): HTMLButtonElement =>
  h('button', { textContent: text, className, onclick });
const sep = (): HTMLElement => h('span', { className: 'sep' });

// `show` is the colour drawn on the dot; `value` is what gets stored (absent = default).
function colorDot(
  show: string | undefined,
  value: string | undefined,
  current: string | undefined,
  set: (c: string | undefined) => void,
): HTMLButtonElement {
  const el = h('button', {
    className: `swatch${value === current ? ' on' : ''}${show ? '' : ' none'}`,
    title: show ?? 'None',
  });
  if (show) el.style.background = show;
  el.onclick = () => mutate(() => set(value));
  return el;
}
const caption = (text: string): HTMLElement => h('span', { className: 'muted', textContent: text });

function groupBar(group: Group): HTMLElement[] {
  const label = h('input', { id: 'label-input', type: 'text', value: group.label, size: 12 });
  label.oninput = () => mutate(() => (group.label = label.value), 'label');
  label.onchange = endUndoGroup;
  label.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === 'Escape') label.blur();
  };
  const out: HTMLElement[] = [
    label,
    ...GROUP_COLORS.map((c) => colorDot(c, c, group.color, (v) => (group.color = v ?? group.color))),
    sep(),
    caption('Text'),
    // The first text colour is the default black.
    ...['#111111', ...NOTE_TEXT_COLORS.slice(1)].map((c, i) =>
      colorDot(c, i === 0 ? undefined : c, group.labelColor, (v) => (v ? (group.labelColor = v) : delete group.labelColor)),
    ),
    sep(),
  ];
  if (group.labelAt) out.push(btn('Reset label', () => mutate(() => delete group.labelAt)));
  out.push(btn('Ungroup', deleteSelection));
  return out;
}

function noteBar(svg: SVGSVGElement, map: WMap, note: Note): HTMLElement[] {
  return [
    btn('Edit', () => editNote(svg, map, note)),
    sep(),
    caption('Text'),
    ...NOTE_TEXT_COLORS.map((c, i) =>
      colorDot(c, i === 0 ? undefined : c, note.color, (v) => (v ? (note.color = v) : delete note.color)),
    ),
    sep(),
    caption('Fill'),
    ...[undefined, ...NOTE_BG_COLORS].map((c) => colorDot(c, c, note.bg, (v) => (v ? (note.bg = v) : delete note.bg))),
    sep(),
    btn('Delete', deleteSelection, 'danger'),
  ];
}

const METHODS: Array<[Point['method'], string]> = [
  [undefined, 'None'],
  ['build', 'Build'],
  ['buy', 'Buy'],
  ['outsource', 'Outsource'],
];

/** Build / buy / outsource: how the component will be delivered. */
function methodMenu(points: Point[]): HTMLElement {
  const button = h('button', { className: 'caret', textContent: 'Method' });
  button.onclick = () =>
    openMenu(
      button,
      METHODS.map(([method, label]) => ({
        label,
        hint: points.every((p) => p.method === method) ? '✓' : undefined,
        onClick: () => mutate(() => points.forEach((p) => (method ? (p.method = method) : delete p.method))),
      })),
    );
  return button;
}

/** Pipeline and submap controls for a single selected point. */
function typeButtons(svg: SVGSVGElement, map: WMap, point: Point): HTMLElement[] {
  const out: HTMLElement[] = [];
  if (point.pipelineOf) {
    out.push(
      btn('Leave pipeline', () =>
        mutate(() => {
          point.y = positionAt(map, point, 0).y;
          delete point.pipelineOf;
        }),
      ),
    );
  } else if (point.kind !== 'anchor') {
    out.push(
      btn('Add variant', () => {
        const at = positionAt(map, point, ui.step);
        const variant: Point = { id: uid(), label: 'New variant', x: clamp01(at.x + 0.08), y: at.y, pipelineOf: point.id };
        const bornStepId = stepIdAt(map, ui.step);
        if (bornStepId) variant.bornStepId = bornStepId;
        mutate(() => {
          map.points.push(variant);
          ui.sel = { ...emptySel(), points: [variant.id] };
        });
        editPointLabel(svg, map, variant);
      }),
    );
  }
  const others = state.maps.filter((m) => m.id !== map.id);
  const submap = h('button', { className: point.kind === 'submap' ? 'caret active' : 'caret', textContent: 'Submap' });
  submap.onclick = () =>
    openMenu(submap, [
      ...others.map((m) => ({
        label: m.name || 'Untitled map',
        hint: point.submapId === m.id ? '✓' : undefined,
        onClick: () =>
          mutate(() => {
            point.kind = 'submap';
            point.submapId = m.id;
          }),
      })),
      ...(others.length === 0 ? [{ label: 'No other maps yet', onClick: () => undefined }] : []),
      ...(point.kind === 'submap'
        ? [
            {
              label: 'Not a submap',
              onClick: () =>
                mutate(() => {
                  delete point.kind;
                  delete point.submapId;
                }),
            },
          ]
        : []),
    ]);
  out.push(submap);
  const target = others.find((m) => m.id === point.submapId);
  if (point.kind === 'submap' && target) out.push(btn(`Open ${target.name || 'map'}`, () => selectMap(target.id)));
  return out;
}

function pointsBar(svg: SVGSVGElement, map: WMap, points: Point[]): HTMLElement[] {
  const single = points.length === 1 ? points[0] : undefined;
  if (single && goneAt(map, single) === ui.step) {
    return [
      h('span', { className: 'muted', textContent: `Removed in ${stepLabel(map, ui.step)}` }),
      btn('Restore', () => mutate(() => delete single.goneStepId)),
    ];
  }
  const out: HTMLElement[] = [];
  if (single) out.push(btn('Rename', () => editPointLabel(svg, map, single)));
  const toggle = (text: string, isOn: (p: Point) => boolean, set: (p: Point, on: boolean) => void) => {
    const on = points.every(isOn);
    return btn(text, () => mutate(() => points.forEach((p) => set(p, !on))), on ? 'active' : '');
  };
  out.push(
    toggle('Anchor', (p) => p.kind === 'anchor', (p, on) => {
      delete p.submapId;
      if (on) p.kind = 'anchor';
      else delete p.kind;
    }),
    toggle('Inertia', (p) => !!p.inertia, (p, on) => (on ? (p.inertia = true) : delete p.inertia)),
    methodMenu(points),
    ...(single ? typeButtons(svg, map, single) : []),
    btn('Group', () => {
      const id = uid();
      mutate(() => {
        const color = GROUP_COLORS[map.groups.length % GROUP_COLORS.length];
        map.groups.push({ id, label: 'Group', color, pointIds: points.map((p) => p.id) });
        ui.sel = { ...emptySel(), group: id };
      });
      focusLabel();
    }),
  );
  const step = map.steps[ui.step - 1];
  if (step && points.some((p) => step.moves[p.id])) {
    out.push(btn('Reset move', () => mutate(() => points.forEach((p) => delete step.moves[p.id]))));
  }
  if (points.some((p) => p.labelAt)) {
    out.push(btn('Reset label', () => mutate(() => points.forEach((p) => delete p.labelAt))));
  }
  const everywhere = !step || points.every((p) => p.bornStepId === step.id);
  out.push(sep(), btn(everywhere ? 'Delete' : 'Remove from this step', deleteSelection, 'danger'));
  return out;
}

/** Where the bar should point: the top-centre of the selection, in map pixels. */
function anchorOf(map: WMap, points: Point[], group: Group | undefined): Pos | null {
  const { sel, step } = ui;
  const at = (p: Point) => pxAt(map, p, step);
  const top = (list: Pos[], lift: number): Pos | null =>
    list.length
      ? { x: list.reduce((sum, p) => sum + p.x, 0) / list.length, y: Math.min(...list.map((p) => p.y)) - lift }
      : null;
  if (group) {
    return top(map.points.filter((p) => group.pointIds.includes(p.id) && visibleAt(map, p, step)).map(at), 52);
  }
  if (points.length) {
    // Clear the label too when it sits above its point.
    const tops = points.map((p) => ({ x: at(p).x, y: at(p).y + Math.min(-12, labelStart(p).y - 12) }));
    return top(tops, 12);
  }
  const link = map.links.find((l) => l.id === sel.link);
  if (link) {
    const ends = map.points.filter((p) => p.id === link.from || p.id === link.to).map(at);
    return ends.length === 2 ? { x: (ends[0].x + ends[1].x) / 2, y: (ends[0].y + ends[1].y) / 2 - 8 } : null;
  }
  const note = map.notes.find((n) => n.id === sel.note);
  return note ? { x: toPx(note).x + 40, y: toPx(note).y - 18 } : null;
}

export function renderSelbar(el: HTMLElement, svg: SVGSVGElement, canvas: HTMLElement): void {
  const map = activeMap();
  if (!map) return;
  const { sel, step } = ui;
  const points = map.points.filter((p) => sel.points.includes(p.id));
  const group = map.groups.find((g) => g.id === sel.group);
  const note = map.notes.find((n) => n.id === sel.note);
  const anchor = anchorOf(map, points, group);
  el.hidden = !anchor;
  if (!anchor) {
    lastKey = '';
    return;
  }
  // Rebuild only when the selection or its state changes, so a focused field keeps focus.
  const moves = map.steps[step - 1]?.moves ?? {};
  const flags = points.map(
    (p) => `${p.kind ?? ''}${p.method ?? ''}${p.submapId ?? ''}${p.pipelineOf ?? ''}${p.inertia ? 'i' : ''}${p.labelAt ? 'l' : ''}${p.goneStepId ?? ''}${moves[p.id] ? 'm' : ''}`,
  );
  const key = [map.id, revision, step, sel.points.join(','), sel.link, sel.group, sel.note, group?.color, group?.labelColor, !!group?.labelAt, note?.color, note?.bg, flags.join(',')].join('|');
  if (key !== lastKey) {
    lastKey = key;
    if (group) el.replaceChildren(...groupBar(group));
    else if (points.length) el.replaceChildren(...pointsBar(svg, map, points));
    else if (note) el.replaceChildren(...noteBar(svg, map, note));
    else el.replaceChildren(btn('Delete', deleteSelection, 'danger'));
  }
  // Sit above the selection, or below it when there is no room, and stay inside the canvas.
  const box = canvas.getBoundingClientRect();
  const origin = svg.getBoundingClientRect();
  const half = el.offsetWidth / 2;
  const x = origin.left - box.left + anchor.x;
  const y = origin.top - box.top + anchor.y - el.offsetHeight - 8;
  el.style.left = `${Math.min(Math.max(x, half + 8), box.width - half - 8)}px`;
  el.style.top = `${y < 6 ? y + el.offsetHeight + 70 : y}px`;
}
