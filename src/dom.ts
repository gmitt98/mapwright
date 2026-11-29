export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function focusLabel(): void {
  // Deferred so it runs after the browser's own focus change for the triggering click.
  setTimeout(() => {
    const input = document.getElementById('label-input');
    if (input instanceof HTMLInputElement) {
      input.focus();
      input.select();
    }
  }, 0);
}

export const fileSafe = (name: string): string => name.trim().replace(/[^\w-]+/g, '-') || 'map';

export function openDialog(title: string, ...body: Array<Node | string>): HTMLDialogElement {
  const dialog = h('dialog', { className: 'dialog' });
  const close = h('button', { textContent: 'Close', onclick: () => dialog.close() });
  dialog.append(
    h('div', { className: 'col' }, h('h2', { textContent: title }), ...body, h('div', { className: 'row' }, close)),
  );
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export const list = (items: string[], className = ''): HTMLElement =>
  h('ul', { className }, ...items.map((text) => h('li', { textContent: text })));
