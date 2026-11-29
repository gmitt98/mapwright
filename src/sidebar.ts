import { h } from './dom';
import { openMenu, toast } from './popups';
import { createMap, deleteMap, duplicateMap, selectMap, state } from './store';

const stepCount = (n: number): string => (n === 0 ? 'no steps' : `${n} step${n === 1 ? '' : 's'}`);

function focusName(): void {
  const input = document.getElementById('map-name');
  if (input instanceof HTMLInputElement) {
    input.focus();
    input.select();
  }
}

export function renderSidebar(el: HTMLElement): void {
  const items = state.maps.map((map) => {
    const more = h('button', { className: 'more', textContent: '⋯', title: 'Map actions', ariaLabel: 'Map actions' });
    more.onclick = () =>
      openMenu(more, [
        {
          label: 'Rename',
          onClick: () => {
            selectMap(map.id);
            focusName();
          },
        },
        { label: 'Duplicate', onClick: () => duplicateMap(map.id) },
        {
          label: 'Delete',
          danger: true,
          onClick: () => {
            deleteMap(map.id);
            toast(`${map.name || 'Untitled map'} deleted`);
          },
        },
      ]);
    return h(
      'li',
      { className: map.id === state.activeId ? 'active' : '' },
      h(
        'button',
        { className: 'map', onclick: () => selectMap(map.id) },
        h('span', { textContent: map.name || 'Untitled map' }),
        h('small', { textContent: stepCount(map.steps.length) }),
      ),
      more,
    );
  });
  el.replaceChildren(
    h('h1', { textContent: 'Mapwright' }),
    h('ul', {}, ...items),
    h('button', { textContent: '+ New map', onclick: createMap }),
    h('span', { className: 'gap' }),
    h(
      'p',
      { className: 'credit' },
      'Wardley Mapping courtesy of ',
      h('a', { href: 'https://medium.com/wardleymaps', target: '_blank', rel: 'noopener', textContent: 'Simon Wardley' }),
      ', CC BY-SA 4.0',
    ),
  );
}
