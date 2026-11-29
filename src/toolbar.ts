import { download, h } from './dom';
import { saveImage } from './exportImage';
import { openHelp } from './help';
import { editInline } from './inlineEdit';
import { goneAt, isNewAt, removeStep, renameStep, stepLabel, uid, visibleAt, type WMap } from './model';
import { openImport, openOwmExport } from './owmDialog';
import { openMenu, toast } from './popups';
import {
  activeMap, canRedo, canUndo, emptySel, exportJson, mutate, redo, setUi, ui, undo, type Mode,
} from './store';

export const TOOLS: Array<[Mode, string, string]> = [
  ['select', 'Select', 'V'],
  ['add', 'Component', 'C'],
  ['connect', 'Link', 'L'],
  ['note', 'Note', 'N'],
];

/** Right side of the top bar: undo, redo, import, export, help. */
export function renderActions(el: HTMLElement): void {
  const map = activeMap();
  if (!map) return;
  const exportBtn = h('button', { className: 'caret', textContent: 'Export' });
  exportBtn.onclick = () =>
    openMenu(
      exportBtn,
      [
        { label: 'Image', hint: 'PNG, every step', onClick: () => void saveImage(map) },
        { label: 'OWM text', hint: 'onlinewardleymaps', onClick: openOwmExport },
        {
          label: 'Backup',
          hint: 'all maps, JSON',
          onClick: () => download(new Blob([exportJson()], { type: 'application/json' }), 'mapwright-maps.json'),
        },
      ],
      'right',
    );
  el.replaceChildren(
    h('button', { className: 'icon', textContent: '↶', title: 'Undo', ariaLabel: 'Undo', disabled: !canUndo(), onclick: undo }),
    h('button', { className: 'icon', textContent: '↷', title: 'Redo', ariaLabel: 'Redo', disabled: !canRedo(), onclick: redo }),
    h('button', { textContent: 'Import', onclick: openImport }),
    exportBtn,
    h('button', { className: 'icon', textContent: '?', title: 'Help', ariaLabel: 'Help', onclick: openHelp }),
  );
}

/** Tool bar under the map. */
export function renderTools(el: HTMLElement): void {
  el.replaceChildren(
    ...TOOLS.map(([mode, text, key]) =>
      h(
        'button',
        { className: ui.mode === mode ? 'active' : '', onclick: () => setUi({ mode, connectFrom: null }) },
        text,
        h('kbd', { textContent: key }),
      ),
    ),
  );
}

// Step pills are rebuilt on every click, so double-clicks are detected by hand.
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

/** What the current step changes, for the hint at the right of the step strip. */
function stepSummary(map: WMap): string {
  const step = map.steps[ui.step - 1];
  if (!step) return '';
  const moved = map.points.filter((p) => step.moves[p.id] && visibleAt(map, p, ui.step)).length;
  const added = map.points.filter((p) => isNewAt(map, p, ui.step)).length;
  const removed = map.points.filter((p) => goneAt(map, p) === ui.step).length;
  return [moved && `${moved} moved`, added && `${added} new`, removed && `${removed} removed`]
    .filter(Boolean)
    .join(' · ');
}

export function renderSteps(el: HTMLElement): void {
  const map = activeMap();
  if (!map) return;
  const comparing = ui.compare && ui.compareWith !== ui.step;
  const pills: HTMLElement[] = [];
  for (let i = 0; i <= map.steps.length; i++) {
    const pill = h('button', {
      textContent: stepLabel(map, i),
      title: 'Double-click to rename. Shift-click to compare',
      className: ui.step === i ? 'pill on' : comparing && ui.compareWith === i ? 'pill cmp' : 'pill',
      onclick: (e) => {
        // Shift-click picks the step to show beside the current one.
        if (e.shiftKey) {
          if (i === ui.step) return;
          if (comparing && ui.compareWith === i) setUi({ compare: false });
          else setUi({ compare: true, compareWith: i });
          return;
        }
        const now = performance.now();
        const isDouble = lastTab.idx === i && now - lastTab.time < 400;
        lastTab = { idx: i, time: isDouble ? 0 : now };
        setUi({ step: i, sel: emptySel(), connectFrom: null });
        if (isDouble) editStepName(el, map, i);
      },
    });
    pill.dataset.step = String(i);
    if (i > 0 && ui.step === i) {
      pill.append(
        h('span', {
          className: 'close',
          textContent: '×',
          title: 'Delete step',
          onclick: (e) => {
            e.stopPropagation();
            const name = stepLabel(map, i);
            mutate(() => {
              removeStep(map, i);
              ui.step = i - 1;
              ui.sel = emptySel();
            });
            toast(`${name} deleted`);
          },
        }),
      );
    }
    pills.push(pill, h('span', { className: 'arrow', textContent: '→' }));
  }
  const summary = stepSummary(map);
  const hint = h('span', { className: 'hint' });
  if (ui.step > 0) {
    hint.append('Drag what changes in this step');
    if (summary) hint.append(' · ', h('b', { textContent: summary }));
  }
  el.replaceChildren(
    ...pills,
    h('button', {
      textContent: '+ Evolve',
      className: 'pill add',
      onclick: () =>
        mutate(() => {
          map.steps.push({ id: uid(), moves: {} });
          ui.step = map.steps.length;
          ui.sel = emptySel();
          ui.mode = 'select';
        }),
    }),
    h('span', { className: 'gap' }),
    hint,
    h('button', {
      textContent: 'Compare',
      title: 'Show another step beside this one. Shift-click a step to choose which',
      className: comparing ? 'active' : '',
      disabled: ui.step === ui.compareWith,
      onclick: () => setUi({ compare: !ui.compare }),
    }),
  );
}
