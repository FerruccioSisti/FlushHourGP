import { canvas, POS, sheet } from './assets';

type Child = Node | string | null | undefined | false | Child[];
type Attrs = Record<string, unknown>;

/** Tiny element helper. on* attributes are listeners, everything else is an attribute. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  const add = (c: Child) => { if (Array.isArray(c)) c.forEach(add); else if (c !== null && c !== undefined && c !== false) e.append(c); };
  kids.forEach(add);
  return e;
}

/** Every sprite in the menus is drawn at exactly 2 screen pixels per art pixel. */
export const DENSITY = 2;
export function art(src: HTMLCanvasElement): HTMLCanvasElement {
  const [c, g] = canvas(src.width, src.height);
  g.drawImage(src, 0, 0);
  c.style.width = src.width * DENSITY + 'px'; c.style.height = src.height * DENSITY + 'px';
  c.setAttribute('aria-hidden', 'true');
  return c;
}
export function pic(name: string): HTMLCanvasElement {
  const p = POS[name], [c, g] = canvas(p[2], p[3]);
  g.drawImage(sheet, p[0], p[1], p[2], p[3], 0, 0, p[2], p[3]);
  return art(c);
}

/** A row of buttons where one is picked. */
export function choice<T extends string | number | boolean>(label: string, options: [T, string][], value: T, onpick: ((v: T) => void) | null, key: string): HTMLElement {
  return h('div', { class: 'choice', role: 'group', 'aria-label': label }, h('span', { class: 'lab' }, label),
    h('div', { class: 'opts' }, options.map(([v, text]) => h('button', { type: 'button', 'data-f': `${key}:${v}`, 'aria-pressed': String(v === value), disabled: !onpick, onclick: () => onpick?.(v) }, text))));
}
