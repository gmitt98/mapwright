export interface InlineEdit {
  left: number; // viewport coordinates of the box's top-left corner
  top: number;
  fontPx: number;
  value: string;
  multiline?: boolean;
  onCommit: (value: string) => void;
}

let commitActive: (() => void) | null = null;

/** Opens a text box over the page. Enter or blur commits, Escape cancels. */
export function editInline(opts: InlineEdit): void {
  commitActive?.();
  // Deferred so the click that opened the editor cannot immediately blur it.
  setTimeout(() => {
    const el = document.createElement(opts.multiline ? 'textarea' : 'input');
    el.className = 'inline-edit';
    el.value = opts.value;
    el.style.left = `${opts.left}px`;
    el.style.top = `${opts.top}px`;
    el.style.fontSize = `${opts.fontPx}px`;
    const fit = () => {
      const lines = el.value.split('\n');
      const longest = Math.max(10, ...lines.map((l) => l.length + 2));
      if (el instanceof HTMLTextAreaElement) {
        el.rows = lines.length;
        el.cols = longest;
      } else {
        el.size = longest;
      }
    };
    let done = false;
    const finish = (commit: boolean) => {
      if (done) return;
      done = true;
      commitActive = null;
      const value = el.value.trim();
      el.remove();
      if (commit) opts.onCommit(value);
    };
    el.addEventListener('input', fit);
    el.addEventListener('blur', () => finish(true));
    el.addEventListener('keydown', (e) => {
      const key = (e as KeyboardEvent).key;
      const shift = (e as KeyboardEvent).shiftKey;
      if (key === 'Escape') finish(false);
      else if (key === 'Enter' && !(opts.multiline && shift)) {
        e.preventDefault();
        finish(true);
      }
    });
    fit();
    document.body.append(el);
    el.focus();
    el.select();
    commitActive = () => finish(true);
  }, 0);
}
