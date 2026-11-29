import { focusLabel, h } from './dom';
import { GROUP_COLORS, goneAt, removePointAt, stepLabel, uid, type Group, type Point, type WMap } from './model';
import { activeMap, emptySel, endUndoGroup, mutate, revision, ui } from './store';

let lastKey = '';

/** Removes whatever is selected. Deleting a group only removes the grouping. */
export function deleteSelection(): void {
  const map = activeMap();
  if (!map) return;
  const { points, link, group, note } = ui.sel;
  if (points.length === 0 && !link && !group && !note) return;
  mutate(() => {
    for (const id of points) removePointAt(map, id, ui.step);
    if (link) map.links = map.links.filter((l) => l.id !== link);
    if (group) map.groups = map.groups.filter((g) => g.id !== group);
    if (note) map.notes = map.notes.filter((n) => n.id !== note);
    ui.sel = emptySel();
  });
}

function labelField(value: string, oninput: (value: string) => void): HTMLElement {
  const input = h('input', { id: 'label-input', type: 'text', value });
  input.oninput = () => oninput(input.value);
  input.onchange = endUndoGroup;
  input.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === 'Escape') input.blur();
  };
  return h('label', {}, 'Label', input);
}

function groupPanel(group: Group): HTMLElement[] {
  const color = h('input', { type: 'color', value: group.color });
  const setColor = (value: string) => {
    color.value = value;
    mutate(() => (group.color = value), 'color');
  };
  color.oninput = () => setColor(color.value);
  const swatches = h(
    'div',
    { className: 'swatches' },
    ...GROUP_COLORS.map((c) => {
      const swatch = h('button', { className: 'swatch', title: c, onclick: () => setColor(c) });
      swatch.style.background = c;
      return swatch;
    }),
  );
  return [
    h('h2', { textContent: 'Group' }),
    labelField(group.label, (value) => mutate(() => (group.label = value), 'label')),
    h('label', {}, 'Colour', color),
    swatches,
    h('button', { textContent: 'Ungroup', onclick: deleteSelection }),
  ];
}

function pointsPanel(map: WMap, ids: string[], moved: string[]): HTMLElement[] {
  const out: HTMLElement[] = [];
  const points = map.points.filter((p) => ids.includes(p.id));
  const single = points.length === 1 ? points[0] : undefined;
  if (single && goneAt(map, single) === ui.step) {
    return [
      h('h2', { textContent: single.label }),
      h('p', { className: 'muted', textContent: `Removed in ${stepLabel(map, ui.step)}` }),
      h('button', { textContent: 'Restore', onclick: () => mutate(() => delete single.goneStepId) }),
    ];
  }
  out.push(h('h2', { textContent: single ? 'Point' : `${ids.length} points` }));
  if (single) out.push(labelField(single.label, (value) => mutate(() => (single.label = value), 'label')));
  const toggle = (text: string, isOn: (p: Point) => boolean, set: (p: Point, on: boolean) => void) => {
    const on = points.every(isOn);
    return h('button', {
      textContent: text,
      className: on ? 'active' : '',
      onclick: () => mutate(() => points.forEach((p) => set(p, !on))),
    });
  };
  out.push(
    h(
      'div',
      { className: 'pair' },
      toggle('Anchor', (p) => p.kind === 'anchor', (p, on) => (on ? (p.kind = 'anchor') : delete p.kind)),
      toggle('Inertia', (p) => !!p.inertia, (p, on) => (on ? (p.inertia = true) : delete p.inertia)),
    ),
  );
  if (points.some((p) => p.labelAt)) {
    out.push(
      h('button', {
        textContent: 'Reset label position',
        onclick: () => mutate(() => points.forEach((p) => delete p.labelAt)),
      }),
    );
  }
  out.push(
    h('button', {
      textContent: 'Group',
      onclick: () => {
        const id = uid();
        mutate(() => {
          const color = GROUP_COLORS[map.groups.length % GROUP_COLORS.length];
          map.groups.push({ id, label: 'Group', color, pointIds: [...ids] });
          ui.sel = { ...emptySel(), group: id };
        });
        focusLabel();
      },
    }),
  );
  if (moved.length > 0) {
    out.push(
      h('button', {
        textContent: `Reset move in ${stepLabel(map, ui.step)}`,
        onclick: () =>
          mutate(() => {
            for (const id of moved) delete map.steps[ui.step - 1].moves[id];
          }),
      }),
    );
  }
  const step = map.steps[ui.step - 1];
  const everywhere = !step || points.every((p) => p.bornStepId === step.id);
  out.push(
    h('button', {
      textContent: everywhere ? 'Delete' : `Remove from ${stepLabel(map, ui.step)} on`,
      className: 'danger',
      onclick: deleteSelection,
    }),
  );
  return out;
}

export function renderInspector(el: HTMLElement): void {
  const map = activeMap();
  if (!map) return;
  const { sel, step } = ui;
  const moves = map.steps[step - 1]?.moves ?? {};
  const moved = sel.points.filter((id) => moves[id]);
  // Rebuild only when the selection changes, so typing in a field keeps focus.
  const flags = map.points
    .filter((p) => sel.points.includes(p.id))
    .map((p) => `${p.kind ?? ''}${p.inertia ? 'i' : ''}${p.labelAt ? 'l' : ''}${p.goneStepId ?? ''}`);
  const key = [map.id, revision, step, sel.points.join(','), sel.link, sel.group, sel.note, moved.length, flags.join(',')].join('|');
  if (key === lastKey) return;
  lastKey = key;

  const group = map.groups.find((g) => g.id === sel.group);
  if (group) {
    el.replaceChildren(...groupPanel(group));
  } else if (sel.link || sel.note) {
    el.replaceChildren(
      h('h2', { textContent: sel.link ? 'Link' : 'Note' }),
      h('button', { textContent: 'Delete', className: 'danger', onclick: deleteSelection }),
    );
  } else if (sel.points.length > 0) {
    el.replaceChildren(...pointsPanel(map, sel.points, moved));
  } else {
    el.replaceChildren(h('p', { className: 'muted', textContent: 'Nothing selected' }));
  }
}
