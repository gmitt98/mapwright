import { h } from './dom';
import { saveImage } from './exportImage';
import { stepLabel, uid } from './model';
import { activeMap, emptySel, mutate, setUi, ui, type Mode } from './store';

const MODES: Array<[Mode, string]> = [
  ['select', 'Select'],
  ['add', 'Add point'],
  ['connect', 'Connect'],
];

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
    h('button', { textContent: 'Save image', onclick: () => void saveImage(map) }),
  );
}

export function renderSteps(el: HTMLElement): void {
  const map = activeMap();
  if (!map) return;
  const tabs = Array.from({ length: map.steps.length + 1 }, (_, i) => {
    const tab = h('button', {
      textContent: stepLabel(i),
      className: ui.step === i ? 'tab active' : 'tab',
      onclick: () => setUi({ step: i, sel: emptySel(), connectFrom: null }),
    });
    if (i > 0 && ui.step === i) {
      tab.append(
        h('span', {
          className: 'close',
          textContent: '×',
          title: 'Delete step',
          onclick: (e) => {
            e.stopPropagation();
            if (!confirm(`Delete ${stepLabel(i)}?`)) return;
            mutate(() => {
              map.steps.splice(i - 1, 1);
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
