import type { Input } from '../shared/kart';
import { settings, type Action } from './settings';

const down = new Set<Action>();
let use: 0 | 1 | -1 = 0;
let racing = false;
export const touch = { on: matchMedia('(pointer:coarse)').matches };

export function setRacing(on: boolean) { racing = on; clearInput(); }
export function clearInput() { down.clear(); use = 0; }

const actionFor = (code: string): Action | null => {
  for (const a in settings.keys) if (settings.keys[a as Action].includes(code)) return a as Action;
  return null;
};
export function press(a: Action) { if (a === 'item') use = 1; else if (a === 'back') use = -1; else down.add(a); }
export function release(a: Action) { down.delete(a); }

addEventListener('keydown', (e) => {
  if (!racing || e.ctrlKey && e.code !== 'ControlLeft' || e.metaKey) return;
  const el = e.target as HTMLElement | null;
  if (el?.closest?.('input,select,dialog,[role=dialog]')) return;
  const a = actionFor(e.code);
  if (!a) return;
  e.preventDefault();
  if (!e.repeat || (a !== 'item' && a !== 'back')) press(a);
});
addEventListener('keyup', (e) => { const a = actionFor(e.code); if (a) release(a); });
addEventListener('blur', clearInput);

/** Reads the controls for one tick. A tap on item stays set until it is read. */
export function readInput(): Input {
  const i: Input = {
    left: down.has('left'), right: down.has('right'), down: down.has('down'), drift: down.has('drift'),
    up: down.has('up') || ((touch.on || settings.gas) && !down.has('down')), use,
  };
  use = 0;
  return i;
}
