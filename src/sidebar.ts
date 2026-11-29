import { download, h } from './dom';
import { openHelp } from './help';
import { openOwmExport, openOwmImport } from './owmDialog';
import { createMap, deleteMap, exportJson, importJson, selectMap, state } from './store';

function importFile(file: File): void {
  void file.text().then((text) => {
    let count = 0;
    try {
      count = importJson(text);
    } catch {
      count = 0;
    }
    if (count === 0) alert('No maps found in that file.');
  });
}

export function renderSidebar(el: HTMLElement): void {
  const picker = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  picker.onchange = () => {
    const file = picker.files?.[0];
    if (file) importFile(file);
  };
  const items = state.maps.map((map) =>
    h(
      'li',
      { className: map.id === state.activeId ? 'active' : '' },
      h('button', {
        className: 'map',
        textContent: map.name || 'Untitled map',
        onclick: () => selectMap(map.id),
      }),
      h('button', {
        className: 'close',
        textContent: '×',
        title: 'Delete map',
        onclick: () => {
          if (confirm(`Delete "${map.name}"? This cannot be undone.`)) deleteMap(map.id);
        },
      }),
    ),
  );
  el.replaceChildren(
    h('h1', { textContent: 'Mapwright' }),
    h('ul', {}, ...items),
    h('button', { textContent: '+ New map', onclick: createMap }),
    h('span', { className: 'gap' }),
    h('button', { textContent: 'Help', onclick: openHelp }),
    h('button', { textContent: 'Export OWM', onclick: openOwmExport }),
    h('button', { textContent: 'Import OWM', onclick: openOwmImport }),
    h('button', {
      textContent: 'Export JSON',
      onclick: () => download(new Blob([exportJson()], { type: 'application/json' }), 'mapwright-maps.json'),
    }),
    h('button', { textContent: 'Import JSON', onclick: () => picker.click() }),
    picker,
    h(
      'p',
      { className: 'credit' },
      'Wardley Mapping courtesy of ',
      h('a', { href: 'https://medium.com/wardleymaps', target: '_blank', rel: 'noopener', textContent: 'Simon Wardley' }),
      ', CC BY-SA 4.0',
    ),
  );
}
