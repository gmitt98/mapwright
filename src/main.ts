import './style.css';
import './overlays.css';
import { h } from './dom';
import { loadExample } from './example';
import { attachInteractions } from './interact';
import { stepLabel } from './model';
import { openImport } from './owmDialog';
import { buildMap, getSize, setSize } from './render';
import { deleteSelection, renderSelbar } from './selbar';
import { renderSidebar } from './sidebar';
import { activeMap, emptySel, endUndoGroup, load, mutate, redo, setUi, subscribe, ui, undo } from './store';
import { renderActions, renderSteps, renderTools, TOOLS } from './toolbar';

function need<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing ${selector}`);
  return node;
}

const sidebar = need<HTMLElement>('#sidebar');
const actions = need<HTMLElement>('#actions');
const steps = need<HTMLElement>('#steps');
const canvas = need<HTMLElement>('#canvas');
const stage = need<HTMLElement>('#stage');
const empty = need<HTMLElement>('#empty');
const selbar = need<HTMLElement>('#selbar');
const tools = need<HTMLElement>('#tools');
const nameInput = need<HTMLInputElement>('#map-name');
const svgMain = need<SVGSVGElement>('#svg-main');
const svgCompare = need<SVGSVGElement>('#svg-compare');

empty.append(
  h('p', { textContent: 'Double-click anywhere to add your first component' }),
  h('small', { textContent: 'Start with who you serve at the top, then what they need below it.' }),
  h(
    'div',
    { className: 'row' },
    h('button', {
      className: 'active',
      textContent: 'Start from an example',
      onclick: () => {
        const map = activeMap();
        if (!map) return;
        mutate(() => loadExample(map));
        setUi({ step: map.steps.length });
      },
    }),
    h('button', { textContent: 'Paste OWM text', onclick: openImport }),
  ),
);

function render(): void {
  const map = activeMap();
  if (!map) return;
  ui.step = Math.min(ui.step, map.steps.length);
  ui.compareWith = Math.min(ui.compareWith, map.steps.length);
  const comparing = ui.compare && ui.compareWith !== ui.step;
  if (document.activeElement !== nameInput) nameInput.value = map.name;
  canvas.dataset.mode = ui.mode;
  svgCompare.style.display = comparing ? '' : 'none';
  // Earlier step on the left (or top), later one after it.
  svgCompare.style.order = ui.compareWith > ui.step ? '1' : '';
  // The map is drawn at the pixel size of its own area, so text never scales.
  setSize(svgMain.clientWidth, svgMain.clientHeight);
  const { w, h: height } = getSize();
  for (const svg of [svgMain, svgCompare]) svg.setAttribute('viewBox', `0 0 ${w} ${height}`);
  svgCompare.replaceChildren(...(comparing ? [buildMap(map, ui.compareWith, { title: stepLabel(map, ui.compareWith) })] : []));
  const { sel } = ui;
  svgMain.replaceChildren(
    buildMap(map, ui.step, {
      sel,
      connectFrom: ui.connectFrom,
      title: comparing ? stepLabel(map, ui.step) : undefined,
      handleFor: ui.mode === 'select' && sel.points.length === 1 ? sel.points[0] : undefined,
    }),
  );
  empty.hidden = map.points.length > 0 || map.notes.length > 0;
  renderSidebar(sidebar);
  renderActions(actions);
  renderSteps(steps);
  renderTools(tools);
  renderSelbar(selbar, svgMain, canvas);
}

nameInput.addEventListener('input', () => {
  const map = activeMap();
  if (map) mutate(() => (map.name = nameInput.value), 'name');
});
nameInput.addEventListener('change', endUndoGroup);
nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === 'Escape') nameInput.blur();
});

document.addEventListener('keydown', (e) => {
  const target = e.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
  if (document.querySelector('dialog[open]')) return;
  const tool = TOOLS.find(([, , key]) => key.toLowerCase() === e.key.toLowerCase());
  if ((e.metaKey || e.ctrlKey) && (e.key === 'z' || e.key === 'Z' || e.key === 'y')) {
    e.preventDefault();
    if (e.shiftKey || e.key === 'y') redo();
    else undo();
  } else if (e.metaKey || e.ctrlKey || e.altKey) {
    return;
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    deleteSelection();
  } else if (e.key === 'Escape') {
    setUi({ mode: 'select', sel: emptySel(), connectFrom: null });
  } else if (tool) {
    setUi({ mode: tool[0], connectFrom: null });
  }
});

load();
subscribe(render);
attachInteractions(svgMain);
new ResizeObserver(() => {
  const { w, h: height } = getSize();
  if (svgMain.clientWidth !== w || svgMain.clientHeight !== height) render();
}).observe(stage);
render();
