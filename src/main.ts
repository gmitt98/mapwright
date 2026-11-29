import './style.css';
import { deleteSelection, renderInspector } from './inspector';
import { attachInteractions } from './interact';
import { stepLabel } from './model';
import { buildMap, H, W } from './render';
import { renderSidebar } from './sidebar';
import { activeMap, emptySel, load, mutate, redo, setUi, subscribe, ui, undo } from './store';
import { renderSteps, renderToolbar } from './toolbar';

function need<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing ${selector}`);
  return node;
}

const sidebar = need<HTMLElement>('#sidebar');
const toolbar = need<HTMLElement>('#toolbar');
const steps = need<HTMLElement>('#steps');
const inspector = need<HTMLElement>('#inspector');
const canvas = need<HTMLElement>('#canvas');
const nameInput = need<HTMLInputElement>('#map-name');
const svgMain = need<SVGSVGElement>('#svg-main');
const svgCompare = need<SVGSVGElement>('#svg-compare');

for (const svg of [svgMain, svgCompare]) {
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMin meet');
}

function render(): void {
  const map = activeMap();
  if (!map) return;
  ui.step = Math.min(ui.step, map.steps.length);
  const comparing = ui.compare && ui.step > 0;
  if (document.activeElement !== nameInput) nameInput.value = map.name;
  canvas.dataset.mode = ui.mode;
  svgCompare.style.display = comparing ? '' : 'none';
  svgCompare.replaceChildren(...(comparing ? [buildMap(map, 0, { title: stepLabel(map, 0) })] : []));
  svgMain.replaceChildren(
    buildMap(map, ui.step, {
      sel: ui.sel,
      connectFrom: ui.connectFrom,
      title: comparing ? stepLabel(map, ui.step) : undefined,
    }),
  );
  renderSidebar(sidebar);
  renderToolbar(toolbar);
  renderSteps(steps);
  renderInspector(inspector);
}

nameInput.addEventListener('input', () => {
  const map = activeMap();
  if (map) mutate(() => (map.name = nameInput.value), 'name');
});
nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === 'Escape') nameInput.blur();
});

document.addEventListener('keydown', (e) => {
  const target = e.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
  if ((e.metaKey || e.ctrlKey) && (e.key === 'z' || e.key === 'Z' || e.key === 'y')) {
    e.preventDefault();
    if (e.shiftKey || e.key === 'y') redo();
    else undo();
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    deleteSelection();
  } else if (e.key === 'Escape') {
    setUi({ mode: 'select', sel: emptySel(), connectFrom: null });
  }
});

load();
subscribe(render);
attachInteractions(svgMain);
render();
