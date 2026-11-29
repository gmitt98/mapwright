import { h } from './dom';
import { undo } from './store';

export interface MenuItem {
  label: string;
  hint?: string;
  danger?: boolean;
  onClick: () => void;
}

let closeMenu: (() => void) | null = null;

/** Opens a small menu under (or beside) an element. Closes on choice, outside click or Escape. */
export function openMenu(anchor: HTMLElement, items: MenuItem[], align: 'left' | 'right' = 'left'): void {
  closeMenu?.();
  const rect = anchor.getBoundingClientRect();
  const menu = h('div', { className: 'menu' });
  for (const item of items) {
    const row = h('button', { className: item.danger ? 'danger' : '' }, h('span', { textContent: item.label }));
    if (item.hint) row.append(h('small', { textContent: item.hint }));
    row.onclick = () => {
      close();
      item.onClick();
    };
    menu.append(row);
  }
  menu.style.top = `${rect.bottom + 4}px`;
  if (align === 'right') menu.style.right = `${window.innerWidth - rect.right}px`;
  else menu.style.left = `${rect.left}px`;
  const onDown = (e: Event) => {
    if (!menu.contains(e.target as Node)) close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  function close(): void {
    menu.remove();
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('keydown', onKey, true);
    closeMenu = null;
  }
  closeMenu = close;
  document.body.append(menu);
  // Registered after this click finishes, so the opening click does not close it.
  setTimeout(() => {
    if (closeMenu !== close) return;
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
  }, 0);
}

let toastTimer = 0;

/** Brief message in the bar under the map, with an Undo button. */
export function toast(text: string): void {
  const el = document.getElementById('toast');
  if (!el) return;
  const hide = () => {
    el.hidden = true;
    window.clearTimeout(toastTimer);
  };
  el.replaceChildren(
    h('span', { textContent: text }),
    h('button', {
      textContent: 'Undo',
      onclick: () => {
        hide();
        undo();
      },
    }),
  );
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(hide, 7000);
}
