import { COURSES, DRIVERS, ITEMS, KARTS, driverInfo, kartInfo, shortName, type CourseId, type DriverId, type KartId } from '../shared/data';
import { CPU_LEVELS, ITEM_MODES, type ConfigPatch, type RoomConfig, type StandingRow } from '../shared/rules';
import { canvas, side } from './assets';
import { sfx } from './audio';
import { art, choice, h, pic } from './dom';
import { fmt } from './render';
import { getScene } from './scene';
import { ACTIONS, bindKey, keyFor, keyLabel, resetKeys, saveSettings, settings, type Action } from './settings';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const ride = (d: DriverId | null, k: KartId) => art(side(d, k));

export function driverPicker(mine: DriverId, taken: Map<DriverId, string>, onpick: (d: DriverId) => void) {
  return h('div', { class: 'drivers' }, DRIVERS.map((d) => {
    const by = taken.get(d.id);
    return h('button', { type: 'button', 'data-f': 'd:' + d.id, 'aria-pressed': String(d.id === mine), disabled: !!by, 'aria-label': driverInfo(d.id).name.replace(/"/g, '') + (by ? `, taken by ${by}` : ''), onclick: () => { sfx('click'); onpick(d.id); } },
      h('span', { class: 'face' }, pic('h_' + d.id)), h('b', {}, by ? by : shortName(d.id)), by ? h('i', {}, 'Taken') : null);
  }));
}

export function kartPicker(driver: DriverId, mine: KartId, equal: boolean, onpick: (k: KartId) => void) {
  return h('div', { class: 'karts' + (equal ? ' same' : '') }, KARTS.map((k) =>
    h('button', { type: 'button', 'data-f': 'k:' + k.id, 'aria-pressed': String(k.id === mine), onclick: () => { sfx('click'); onpick(k.id); } }, ride(k.id === mine ? driver : null, k.id), h('b', {}, k.name), h('span', {}, k.perk))));
}
export const rideLine = (d: DriverId, k: KartId, equal: boolean) =>
  h('div', { class: 'ride' }, ride(d, k), h('div', {}, h('h3', {}, `${driverInfo(d).name} in ${kartInfo(k).name}`), h('p', {}, equal ? 'Equal karts is on. Same stats for everyone, so kart choice is just looks.' : kartInfo(k).perk)));

/** Host settings. Everyone sees them, only the host can press them. */
export function configPanel(cfg: RoomConfig, solo: boolean, set: ((c: ConfigPatch) => void) | null) {
  const on = <K extends Exclude<keyof RoomConfig, 'banned'>>(k: K) => (set ? (v: RoomConfig[K]) => set({ [k]: v } as ConfigPatch) : null);
  return [h('div', { class: 'cfg' },
    solo ? null : choice('Empty spots', [[true, 'Fill with CPUs'], [false, 'Players only']], cfg.fill, on('fill'), 'fill'),
    choice('Race size', [2, 3, 4, 5, 6, 7, 8].map((n) => [n, String(n)] as [number, string]), cfg.fill ? cfg.size : -1, cfg.fill ? on('size') : null, 'size'),
    choice('CPU difficulty', CPU_LEVELS.map((c) => [c, cap(c)] as [typeof c, string]), cfg.cpu, on('cpu'), 'cpu'),
    choice('Items', ITEM_MODES.map((c) => [c, cap(c)] as [typeof c, string]), cfg.items, on('items'), 'items'),
    choice('Laps', [['course', 'Course default'], [1, '1'], [3, '3'], [5, '5'], [7, '7']] as [RoomConfig['laps'], string][], cfg.laps, on('laps'), 'laps'),
    choice('Equal karts', [[false, 'Off'], [true, 'On']], cfg.equal, on('equal'), 'equal')), itemSwitches(cfg, set)];
}

/** One switch per item. Lit up means it can come out of the boxes. */
function itemSwitches(cfg: RoomConfig, set: ((c: ConfigPatch) => void) | null) {
  const none = cfg.items === 'off', off = cfg.banned.length;
  return h('div', { class: 'switches', role: 'group', 'aria-label': 'Which items' }, h('span', { class: 'lab' }, 'Which items'),
    h('p', {}, none ? 'Items are off, so none of these will show up.' : `${off ? `${off} switched off.` : 'All of them are on.'}${set ? ' Press an item to switch it on or off.' : ''}`),
    h('div', {}, ITEMS.map((i) => {
      const on = !cfg.banned.includes(i.id);
      return h('button', { type: 'button', 'data-f': 'item:' + i.id, 'aria-pressed': String(on), disabled: !set || none, title: i.desc, onclick: () => { sfx('click'); set!({ item: i.id, on: !on }); } }, h('span', { class: 'ic' }, pic(i.icon)), h('b', {}, i.name), on ? null : h('i', {}, 'Off'));
    })));
}

const maps = new Map<CourseId, HTMLCanvasElement>();
/** The painted floor seen from above, laid on its side like the demo. */
function courseMap(id: CourseId) {
  let c = maps.get(id);
  if (!c) {
    const [t, g] = canvas(150, 76);
    g.translate(75, 38); g.rotate(Math.PI / 2); g.drawImage(getScene(id).floor, 0, 0, 1024, 1024, -38, -75, 76, 150);
    maps.set(id, (c = t));
  }
  return art(c);
}
export function coursePicker(o: { picked?: CourseId | null; onpick?: (c: CourseId) => void; votes?: Partial<Record<CourseId, DriverId[]>>; host?: (c: CourseId) => void }) {
  return h('div', { class: 'courses' }, COURSES.map((c) => h('div', { class: 'course' + (o.picked === c.id ? ' on' : '') },
    h('button', { type: 'button', class: 'plain', 'data-f': 'c:' + c.id, 'aria-pressed': String(o.picked === c.id), onclick: () => { sfx('click'); o.onpick?.(c.id); } },
      h('span', { class: 'map' }, courseMap(c.id)), h('b', {}, c.name), h('span', { class: 'desc' }, c.desc), h('span', { class: 'boxline' }, pic(c.itemBox), `${c.laps} laps`)),
    o.votes ? h('div', { class: 'votes' }, o.votes[c.id]?.length ? o.votes[c.id]!.map((d) => pic('h_' + d)) : h('span', {}, 'No votes yet')) : null,
    o.host ? h('button', { type: 'button', class: 'pickit', 'data-f': 'h:' + c.id, onclick: () => o.host!(c.id) }, 'Skip vote, race here') : null)));
}

export interface ResultLine { place: number; driver: DriverId; kart: KartId; name: string; me: boolean; human: boolean; time: number | null; points: number; total: number | null }
export function resultsTable(rows: ResultLine[], total = 'GP total') {
  return h('table', { class: 'results' },
    h('thead', {}, h('tr', {}, h('th', { colspan: 2 }, 'Place'), h('th', {}, 'Racer'), h('th', { class: 'num' }, 'Time'), h('th', { class: 'num' }, 'Points'), h('th', { class: 'num' }, total))),
    h('tbody', {}, rows.map((r) => h('tr', { class: r.me ? 'me' : '' },
      h('td', { class: 'pl' }, String(r.place)), h('td', { class: 'fc' }, pic('h_' + r.driver)), h('td', { class: 'nm' }, h('b', {}, r.name), h('span', {}, r.human ? (r.name === shortName(r.driver) ? 'Player' : shortName(r.driver)) : 'CPU')),
      h('td', { class: 'num' }, r.time === null ? 'No finish' : fmt(r.time)), h('td', { class: 'num' }, '+' + r.points), h('td', { class: 'num' }, r.total === null ? '' : String(r.total))))));
}

/** The GP leaderboard, winner first. */
export function standingsTable(rows: StandingRow[], me: number) {
  return h('table', { class: 'results standings' },
    h('thead', {}, h('tr', {}, h('th', { colspan: 2 }, 'Place'), h('th', {}, 'Racer'), h('th', { class: 'num' }, 'Races won'), h('th', { class: 'num' }, 'Points'))),
    h('tbody', {}, rows.map((r, i) => h('tr', { class: r.member && r.member === me ? 'me' : '' },
      h('td', { class: 'pl' }, String(i + 1)), h('td', { class: 'fc' }, pic('h_' + r.driver)), h('td', { class: 'nm' }, h('b', {}, r.human ? r.name : shortName(r.driver)), h('span', {}, r.human ? shortName(r.driver) : 'CPU')),
      h('td', { class: 'num' }, String(r.wins)), h('td', { class: 'num' }, String(r.points))))));
}

export function itemList() {
  return h('div', { class: 'items' }, ITEMS.map((i) => h('div', {}, h('span', { class: 'ic' }, pic(i.icon)), h('span', {}, h('h3', {}, i.name), i.desc))));
}

/** Controls and drifting, on the title screen and in settings. */
export function guide() {
  const k = (a: Action) => h('kbd', {}, keyFor(a));
  const row = (keys: Node[], text: string) => [h('dt', {}, keys), h('dd', {}, text)];
  return h('div', { class: 'guide' },
    h('div', {}, h('h2', {}, 'Controls'),
      h('dl', {}, row([k('up'), k('down')], 'Gas and brake'), row([k('left'), k('right')], 'Steer'), row([k('drift')], 'Hold while steering to drift'), row([k('item')], 'Use your item'), row([k('back')], 'Throw it behind you')),
      h('p', {}, 'Arrow keys work too. On a phone, use the buttons on the screen. The gas is automatic there.')),
    h('div', {}, h('h2', {}, 'How to drift'), h('ol', {},
      h('li', {}, `Get up to speed, then steer into a corner and hold ${keyFor('drift')}. Keep holding both.`),
      h('li', {}, 'Watch the sparks by your back wheels while it charges.', h('br'), h('i', { style: 'background:#fff' }), 'white: no boost yet', h('br'), h('i', { style: 'background:#ffd23c' }), 'yellow: small boost', h('br'), h('i', { style: 'background:#ff6fae' }), 'pink: big boost'),
      h('li', {}, `Let go of ${keyFor('drift')} as you leave the corner to get the boost.`),
      h('li', {}, 'Steer the other way mid-drift to open up the turn. If you stop steering, the drift ends.'))));
}

let dlg: HTMLDialogElement | null = null;
export const dialogOpen = () => !!dlg?.open;
export function closeDialog() { dlg?.close(); }

/** Settings, plus race options when one is on. */
export function openSettings(race: { title: string; resume: string; leave: string; onLeave: () => void } | null, onClose?: () => void) {
  dlg?.close();
  const d = h('dialog', { class: 'settings', 'aria-label': 'Settings' });
  dlg = d;
  let waiting: { a: Action; slot: number } | null = null;
  const draw = () => {
    const y = d.scrollTop, focus = (document.activeElement as HTMLElement | null)?.dataset?.f;
    const slider = (label: string, key: 'music' | 'sound') => h('label', { class: 'slide' }, h('span', { class: 'lab' }, label), h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(settings[key] * 100), 'data-f': key,
      oninput: (e: Event) => { settings[key] = +(e.target as HTMLInputElement).value / 100; saveSettings(); }, onchange: () => { if (key === 'sound') sfx('box'); } }));
    const set = <K extends 'cam' | 'gas' | 'calm'>(k: K) => (v: (typeof settings)[K]) => { settings[k] = v; saveSettings(); draw(); };
    d.replaceChildren(
      h('div', { class: 'dhead' }, h('h2', {}, race?.title ?? 'Settings'), h('button', { type: 'button', class: 'go', 'data-f': 'close', onclick: () => d.close() }, race ? race.resume : 'Done')),
      race ? h('button', { type: 'button', class: 'leave', onclick: () => { d.close(); race.onLeave(); } }, race.leave) : '',
      h('div', { class: 'cfg' }, slider('Music', 'music'), slider('Sound effects', 'sound'),
        choice('Camera', [['near', 'Close'], ['normal', 'Normal'], ['far', 'Far']], settings.cam, set('cam'), 'cam'),
        choice('Auto accelerate', [[false, 'Off'], [true, 'On']], settings.gas, set('gas'), 'gas'),
        choice('Less shake and flashing', [[false, 'Off'], [true, 'On']], settings.calm, set('calm'), 'calm')),
      h('h3', {}, 'Change your keys'),
      h('div', { class: 'keys' }, ACTIONS.map(([a, label]) => h('div', {}, h('span', {}, label), [0, 1].map((slot) => {
        const on = waiting?.a === a && waiting.slot === slot;
        return h('button', { type: 'button', 'data-f': `key:${a}${slot}`, 'aria-pressed': String(on), 'aria-label': `${label}, key ${slot + 1}: ${keyLabel(settings.keys[a][slot])}`, onclick: () => { waiting = { a, slot }; draw(); } }, on ? 'Press a key' : keyLabel(settings.keys[a][slot]));
      })))),
      h('button', { type: 'button', 'data-f': 'reset', onclick: () => { resetKeys(); draw(); } }, 'Reset keys'),
      guide());
    d.scrollTop = y;
    if (focus) d.querySelector<HTMLElement>(`[data-f="${focus}"]`)?.focus({ preventScroll: true });
  };
  d.addEventListener('keydown', (e) => {
    if (!waiting) return;
    e.preventDefault(); e.stopPropagation();
    if (e.code !== 'Escape') bindKey(waiting.a, waiting.slot, e.code);
    waiting = null; draw();
  });
  d.addEventListener('cancel', (e) => { if (waiting) { e.preventDefault(); waiting = null; draw(); } });
  d.addEventListener('close', () => { d.remove(); if (dlg === d) dlg = null; onClose?.(); });
  document.body.append(d);
  draw();
  d.showModal();
  d.scrollTop = 0;
}

let toastT: ReturnType<typeof setTimeout>;
export function toast(msg: string) {
  let t = document.querySelector<HTMLElement>('.toast');
  if (!t) { t = h('div', { class: 'toast', role: 'status' }); document.body.append(t); }
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t!.hidden = true; }, 4500);
}
