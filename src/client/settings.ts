export type Action = 'left' | 'right' | 'up' | 'down' | 'drift' | 'item' | 'back';
export const ACTIONS: [Action, string][] = [
  ['up', 'Gas'], ['down', 'Brake and reverse'], ['left', 'Steer left'], ['right', 'Steer right'], ['drift', 'Drift'], ['item', 'Use item'], ['back', 'Throw item backwards'],
];
export type Keys = Record<Action, string[]>;
export interface Settings { keys: Keys; music: number; sound: number; cam: 'near' | 'normal' | 'far'; gas: boolean; calm: boolean }

export const DEFAULT_KEYS: Keys = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  drift: ['Space', ''], item: ['KeyE', 'ShiftLeft'], back: ['KeyQ', ''],
};
const KEY = 'fhgp-settings';
const copyKeys = (k: Keys): Keys => Object.fromEntries(Object.entries(k).map(([a, v]) => [a, [...v]])) as Keys;

function load(): Settings {
  const s: Settings = { keys: copyKeys(DEFAULT_KEYS), music: 0.7, sound: 0.8, cam: 'normal', gas: false, calm: matchMedia('(prefers-reduced-motion:reduce)').matches };
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    for (const v of ['music', 'sound'] as const) if (typeof p[v] === 'number') s[v] = Math.min(1, Math.max(0, p[v]!));
    if (p.cam === 'near' || p.cam === 'far') s.cam = p.cam;
    if (typeof p.gas === 'boolean') s.gas = p.gas;
    if (typeof p.calm === 'boolean') s.calm = p.calm;
    for (const [a] of ACTIONS) { const k = p.keys?.[a]; if (Array.isArray(k) && k.length === 2 && k.every((c) => typeof c === 'string')) s.keys[a] = [...k]; }
  } catch { /* a broken save just means defaults */ }
  return s;
}
export const settings = load();
const watchers = new Set<() => void>();
export const onSettings = (f: () => void) => { watchers.add(f); };
export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private window */ }
  for (const f of watchers) f();
}
export function resetKeys() { settings.keys = copyKeys(DEFAULT_KEYS); saveSettings(); }

/** Gives a key to an action and takes it away from whatever had it. */
export function bindKey(action: Action, slot: number, code: string) {
  for (const [a] of ACTIONS) settings.keys[a] = settings.keys[a].map((c) => (c === code ? '' : c));
  settings.keys[action][slot] = code;
  saveSettings();
}

export function keyLabel(code: string): string {
  if (!code) return 'None';
  const named: Record<string, string> = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt' };
  return named[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
}
export const keyFor = (a: Action) => keyLabel(settings.keys[a].find(Boolean) ?? '');
