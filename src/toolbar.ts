import { h } from './dom';
import { saveImage } from './exportImage';
import { editInline } from './inlineEdit';
import { removeStep, renameStep, stepLabel, uid, type WMap } from './model';
import { activeMap, canRedo, canUndo, emptySel, mutate, redo, setUi, ui, undo, type Mode } from './store';

const MODES: Array<[Mode, string]> = [
  ['select', 'Select'],
  ['add', 'Add point'],
  ['connect', 'Connect'],
  ['note', 'Add note'],
];

// Tabs are rebuilt on every click, so double-clicks are detected by hand.
let lastTab = { idx: -1, time: 0 };

function editStepName(el: HTMLElement, map: WMap, idx: number): void {
  const rect = el.querySelector(`[data-step="${idx}"]`)?.getBoundingClientRect();
  if (!rect) return;
  editInline({
    left: rect.left,
    top: rect.top,
    fontPx: 14,
    value: stepLabel(map, idx),
    onCommit: (value) => mutate(() => renameStep(map, idx, value)),
  });
}

export function renderToolbar(el: HTMLElement): void {
  const map = activeMap();
  if (!map) return;
  el.replaceChildren(
    ...MODES.map(([mode, text]) =>
      h('button', {
        textContent: text,
        className: ui.mode === mode ? 'active' : '',
        onclick: () => setUi({ mode, connectFrom: null }),
      }),
    ),
    h('span', { className: 'gap' }),
    h('button', { textContent: 'Undo', disabled: !canUndo(), onclick: undo }),
    h('button', { textContent: 'Redo', disabled: !canRedo(), onclick: redo }),
    h('button', { textContent: 'Save image', onclick: () => void saveImage(map) }),
  );
}

export function renderSteps(el: HTMLElement): void {
  const map = activeMap();
  if (!map) return;
  const tabs = Array.from({ length: map.steps.length + 1 }, (_, i) => {
    const tab = h('button', {
      textContent: stepLabel(map, i),
      title: 'Double-click to rename',
      className: ui.step === i ? 'tab active' : 'tab',
      onclick: () => {
        const now = performance.now();
        const isDouble = lastTab.idx === i && now - lastTab.time < 400;
        lastTab = { idx: i, time: isDouble ? 0 : now };
        setUi({ step: i, sel: emptySel(), connectFrom: null });
        if (isDouble) editStepName(el, map, i);
      },
    });
    tab.dataset.step = String(i);
    if (i > 0 && ui.step === i) {
      tab.append(
        h('span', {
          className: 'close',
          textContent: '×',
          title: 'Delete step',
          onclick: (e) => {
            e.stopPropagation();
            if (!confirm(`Delete ${stepLabel(map, i)}?`)) return;
            mutate(() => {
              removeStep(map, i);
              ui.step = i - 1;
              ui.sel = emptySel();
            });
          },
        }),
      );
    }
    return tab;
  });
  const compare = h('input', {
    type: 'checkbox',
    checked: ui.compare,
    disabled: ui.step === 0,
    onchange: () => setUi({ compare: !ui.compare }),
  });
  el.replaceChildren(
    ...tabs,
    h('button', {
      textContent: '+ Evolve',
      className: 'tab add',
      onclick: () =>
        mutate(() => {
          map.steps.push({ id: uid(), moves: {} });
          ui.step = map.steps.length;
          ui.sel = emptySel();
          ui.mode = 'select';
        }),
    }),
    h('span', { className: 'gap' }),
    h('label', { className: ui.step === 0 ? 'check disabled' : 'check' }, compare, 'Compare with original'),
  );
}
