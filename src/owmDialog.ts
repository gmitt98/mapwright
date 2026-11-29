import { download, fileSafe, h, list, openDialog } from './dom';
import { stepLabel } from './model';
import { applyOwm, owmToNewMap, parseOwm, toOwm, type OwmResult } from './owm';
import { activeMap, addMap, importJson, mutate, setUi, ui } from './store';

export function openOwmExport(): void {
  const map = activeMap();
  if (!map) return;
  const stepSelect = (selected: number) => {
    const select = h('select');
    for (let i = 0; i <= map.steps.length; i++) select.append(h('option', { value: String(i), textContent: stepLabel(map, i) }));
    select.value = String(selected);
    return select;
  };
  const from = stepSelect(Math.max(0, ui.step - 1));
  const to = stepSelect(ui.step);
  const text = h('textarea', { readOnly: true, spellcheck: false });
  const warnings = h('div');
  const refresh = () => {
    const out = toOwm(map, Number(from.value), Number(to.value));
    text.value = out.text;
    warnings.replaceChildren(list(out.warnings));
  };
  from.onchange = refresh;
  to.onchange = refresh;
  refresh();
  const copy = h('button', { textContent: 'Copy' });
  copy.onclick = () => {
    text.select();
    void navigator.clipboard?.writeText(text.value).then(
      () => (copy.textContent = 'Copied'),
      () => (copy.textContent = 'Press Ctrl/Cmd+C'),
    );
  };
  const save = h('button', {
    textContent: 'Download .owm',
    onclick: () => {
      const suffix = from.value === to.value ? '' : `-${fileSafe(stepLabel(map, Number(to.value)))}`;
      download(new Blob([text.value], { type: 'text/plain' }), `${fileSafe(map.name)}${suffix}.owm`);
    },
  });
  const steps =
    map.steps.length > 0
      ? [h('div', { className: 'row' }, h('label', {}, 'Components at ', from), h('label', {}, 'Evolve to ', to))]
      : [];
  openDialog('Export OWM', ...steps, text, warnings, h('div', { className: 'row' }, copy, save));
}

export function openImport(): void {
  const stepTarget = h('span');
  const refreshTarget = () => (stepTarget.textContent = ` Next step of "${activeMap()?.name ?? ''}"`);
  refreshTarget();
  const text = h('textarea', { spellcheck: false, placeholder: 'title My map\ncomponent Customer [0.95, 0.60]\ncomponent Tea [0.80, 0.45]\nCustomer->Tea\nevolve Tea 0.70' });
  const picker = h('input', { type: 'file', accept: '.owm,.wardleymap,.txt,.json,text/plain,application/json', hidden: true });
  picker.onchange = () => void picker.files?.[0]?.text().then((content) => (text.value = content));
  const radio = (value: string, checked: boolean) => h('input', { type: 'radio', name: 'owm-target', value, checked });
  const asNew = radio('new', true);
  const asStep = radio('step', false);
  const result = h('div');
  const show = (r: OwmResult) => {
    result.replaceChildren(
      list([r.summary.join(', ')]),
      ...(r.skipped.length ? [h('p', { className: 'muted', textContent: `Skipped ${r.skipped.length} line(s):` }), list(r.skipped, 'skipped')] : []),
    );
  };
  const run = h('button', { textContent: 'Import', className: 'active' });
  run.onclick = () => {
    // A JSON backup made with Export > Backup restores whole maps.
    if (/^\s*[[{]/.test(text.value)) {
      let count = 0;
      try {
        count = importJson(text.value);
      } catch {
        count = 0;
      }
      const message = count ? `${count} map(s) restored from backup.` : 'That JSON is not a Mapwright backup.';
      result.replaceChildren(h('p', { className: 'muted', textContent: message }));
      if (count) text.value = '';
      refreshTarget();
      return;
    }
    const parsed = parseOwm(text.value);
    if (parsed.components.length === 0) {
      result.replaceChildren(h('p', { className: 'muted', textContent: 'No components found.' }));
      return;
    }
    const current = activeMap();
    if (asStep.checked && current) {
      let outcome: OwmResult | undefined;
      mutate(() => (outcome = applyOwm(current, parsed)));
      setUi({ step: current.steps.length });
      if (outcome) show(outcome);
    } else {
      const { map, result: outcome } = owmToNewMap(parsed);
      addMap(map, map.steps.length);
      show(outcome);
    }
    text.value = '';
    refreshTarget();
  };
  openDialog(
    'Import',
    h('p', { className: 'muted', textContent: 'OnlineWardleyMaps text, or a Mapwright JSON backup.' }),
    text,
    h('div', { className: 'row' }, h('label', {}, asNew, ' New map'), h('label', {}, asStep, stepTarget)),
    h('div', { className: 'row' }, run, h('button', { textContent: 'Choose file', onclick: () => picker.click() }), picker),
    result,
  );
}
