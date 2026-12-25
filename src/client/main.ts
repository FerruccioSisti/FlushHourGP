import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import './style.css';
import { COURSES, DRIVERS, courseInfo, isCourse, isDriver, isKart, shortName, type CourseId, type DriverId, type KartId } from '../shared/data';
import { CODE_CHARS, cleanName, NAME_MAX, type RaceInfo, type RoomInfo } from '../shared/protocol';
import { cleanConfig, DEFAULT_CONFIG, fillSeats, MAX_PLAYERS, GP_RACES, racerCount, startLabel, type ConfigPatch, type RoomConfig, type StandingRow } from '../shared/rules';
import { Gp } from '../shared/gp';
import { loadAtlas } from './assets';
import { playSong } from './audio';
import { h } from './dom';
import { press, release, setRacing, touch } from './input';
import { createRoom, Net, savedToken } from './net';
import { NetRace } from './netrace';
import { closeDialog, configPanel, coursePicker, dialogOpen, driverPicker, guide, itemList, kartPicker, openSettings, resultsTable, ride, rideLine, standingsTable, toast, type ResultLine } from './pieces';
import { SoloRace } from './solo';
import { Stage } from './stage';

type Screen = 'title' | 'solo' | 'soloRace' | 'soloResults' | 'joining' | 'room' | 'race';
const app = document.getElementById('app')!;

// ---- remembered between visits
interface Prefs { name: string; driver: DriverId; kart: KartId; course: CourseId; solo: RoomConfig }
/** False until they have chosen: a new person gets a free driver in that driver's own kart. */
let picked = false;
const prefs: Prefs = { name: '', driver: 'hammoudi', kart: 'hammoudi', course: 'jackson', solo: { ...DEFAULT_CONFIG } };
try {
  const p = JSON.parse(localStorage.getItem('fhgp-me') ?? '{}') as Partial<Prefs>;
  if (typeof p.name === 'string') prefs.name = p.name.slice(0, NAME_MAX);
  if (isDriver(p.driver)) { prefs.driver = p.driver; picked = true; }
  if (isKart(p.kart)) prefs.kart = p.kart;
  if (isCourse(p.course)) prefs.course = p.course;
  prefs.solo = { ...cleanConfig(DEFAULT_CONFIG, p.solo), fill: true };
} catch { /* start fresh */ }
const savePrefs = () => { try { localStorage.setItem('fhgp-me', JSON.stringify(prefs)); } catch { /* private window */ } };
const rnd = () => Math.random();

// ---- what is on screen
let screen: Screen = 'title';
let notice = '';
let linkCode = location.pathname.match(/^\/r\/([A-Za-z]{4})\/?$/)?.[1].toUpperCase() ?? '';
let net: Net | null = null, room: RoomInfo | null = null, race: NetRace | null = null, soloRows: ResultLine[] = [], busy = false;
let soloGp = new Gp(), soloCourse: CourseId = prefs.course, soloNext: CourseId = prefs.course, soloRaced: CourseId[] = [];
let stage: Stage;

const seed = () => Math.floor(rnd() * 2 ** 32);
function attract() {
  const course = COURSES[Math.floor(rnd() * COURSES.length)].id;
  const view = new SoloRace({ course, laps: 9, cfg: { ...DEFAULT_CONFIG }, seats: fillSeats([], DRIVERS.map((d) => d.id), DEFAULT_CONFIG, rnd), seed: seed(), lead: 0 });
  view.focus = 5;
  stage.start(view, { attract: true, onTick: () => { if (view.time > 40) attract(); } });
}

function go(s: Screen) {
  const was = screen;
  screen = s;
  const racing = s === 'soloRace' || s === 'race';
  setRacing(racing);
  document.body.classList.toggle('racing', racing);
  if (!racing) { closeDialog(); playSong('lobby'); }
  if (s === 'title') attract(); else if (!racing) stage.stop();
  render();
  if (was !== s && !racing) scrollTo(0, 0);
}

function render() {
  const f = (document.activeElement as HTMLElement | null)?.dataset?.f;
  const view = { title: titleScreen, solo: soloScreen, soloRace: raceScreen, race: raceScreen, soloResults: soloResults, joining: joiningScreen, room: roomScreen }[screen]();
  app.replaceChildren(...view);
  if (f) app.querySelector<HTMLElement>(`[data-f="${CSS.escape(f)}"]`)?.focus({ preventScroll: true });
  stage.fit();
}
const top = (...left: (Node | null)[]) => h('header', { class: 'top' }, h('div', { class: 'in' }, h('span', { class: 'logo' }, 'Flush Hour GP'), left, h('button', { type: 'button', 'data-f': 'settings', onclick: () => openSettings(null, () => { if (screen === 'title') render(); }) }, 'Settings')));

// ---- title
function titleScreen(): Node[] {
  const nameBox = h('input', { id: 'name', maxlength: NAME_MAX, value: prefs.name, placeholder: 'Your name', autocomplete: 'off', spellcheck: 'false', oninput: (e: Event) => { prefs.name = (e.target as HTMLInputElement).value; savePrefs(); } });
  const need = (f: () => void) => () => {
    if (!prefs.name.trim()) { toast('Type your name first, so your friends know who you are.'); nameBox.focus(); return; }
    f();
  };
  const code = h('input', { id: 'code', maxlength: 4, placeholder: 'ABCD', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Room code', oninput: () => { code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ''); } });
  const joinCode = need(() => {
    if (![...code.value].every((c) => CODE_CHARS.includes(c)) || code.value.length !== 4) { toast('Room codes are four letters, like BKRT.'); code.focus(); return; }
    join(code.value);
  });
  return [top(), h('main', {},
    h('div', { class: 'band' }, h('h1', { class: 'sr' }, 'Flush Hour GP'), h('div', { class: 'screen' }, stage.el)),
    h('section', { class: 'start' }, h('div', { class: 'in' },
      notice ? h('p', { class: 'notice', role: 'alert' }, notice) : null,
      h('label', { class: 'field', for: 'name' }, h('span', { class: 'lab' }, 'Your name'), nameBox),
      linkCode ? h('div', { class: 'acts' }, h('button', { type: 'button', class: 'go big', 'data-f': 'joinlink', disabled: busy, onclick: need(() => join(linkCode)) }, `Join room ${linkCode}`), h('button', { type: 'button', onclick: () => { linkCode = ''; history.replaceState(null, '', '/'); render(); } }, 'Do something else'))
        : h('div', { class: 'acts' },
          h('button', { type: 'button', class: 'go big', 'data-f': 'create', disabled: busy, onclick: need(create) }, 'Create room'),
          h('form', { class: 'joinform', onsubmit: (e: Event) => { e.preventDefault(); joinCode(); } }, code, h('button', { type: 'submit', class: 'big' }, 'Join with code')),
          h('button', { type: 'button', class: 'big sun', 'data-f': 'solo', onclick: () => { notice = ''; go('solo'); } }, 'Solo')))),
    h('section', { class: 'pale' }, h('div', { class: 'in' }, guide())),
    h('section', { class: 'sunny' }, h('div', { class: 'in' }, h('h2', {}, 'Items'), h('p', {}, `You get better ones the further back you are. Triples stay in your slot until you have used all three.`), itemList())))];
}

// ---- solo
const pickCfg = (c: ConfigPatch) => { prefs.solo = cleanConfig(prefs.solo, c); savePrefs(); render(); };
function soloScreen(): Node[] {
  const c = prefs.solo;
  return [top(h('button', { type: 'button', 'data-f': 'home', onclick: () => go('title') }, 'Back')), h('main', {},
    h('section', { class: 'pale' }, h('div', { class: 'in' }, h('h1', {}, 'Solo'), h('p', {}, 'You against the CPUs over 4 races. Pick the next course after each one. Works without a connection once the page has loaded.'),
      h('h2', {}, 'First course'), coursePicker({ picked: prefs.course, onpick: (id) => { prefs.course = id; savePrefs(); render(); } }))),
    h('section', { class: 'red' }, h('div', { class: 'in' }, h('h2', {}, 'Race settings'), configPanel(c, true, pickCfg))),
    h('section', { class: 'pale' }, h('div', { class: 'in' }, pickers(new Map(), prefs.driver, prefs.kart, c.equal, (d, k) => { if (d) prefs.driver = d; if (k) prefs.kart = k; picked = true; savePrefs(); render(); }))),
    h('div', { class: 'bar' }, h('div', { class: 'in' }, h('span', {}, `${GP_RACES} races, most points wins. First up: ${courseInfo(prefs.course).name}.`), h('button', { type: 'button', class: 'go big', 'data-f': 'go', onclick: newSoloGp }, startLabel(1, c).text))))];
}
function pickers(taken: Map<DriverId, string>, d: DriverId, k: KartId, equal: boolean, on: (d: DriverId | null, k: KartId | null) => void): Node[] {
  return [h('h2', {}, 'Pick your driver'), h('p', {}, 'This is just who you are. In a room, each driver can only be picked once.'), driverPicker(d, taken, (x) => on(x, null)),
    h('h2', {}, 'Pick your kart'), h('p', {}, equal ? 'Equal karts is on, so everyone drives the same. Pick on looks.' : 'The kart gives you the perk, and any driver can use any kart. Two people can pick the same one.'), kartPicker(d, k, equal, (x) => on(null, x)), rideLine(d, k, equal)];
}
function newSoloGp() { soloGp = new Gp(); startSolo(prefs.course); }
function startSolo(course: CourseId) {
  const c = prefs.solo, gp = soloGp, me = { driver: prefs.driver, kart: prefs.kart, name: cleanName(prefs.name || shortName(prefs.driver)), human: true };
  const seats = gp.seats([me], DRIVERS.map((d) => d.id).filter((d) => d !== me.driver), c, rnd);
  const view = new SoloRace({ course, laps: c.laps === 'course' ? courseInfo(course).laps : c.laps, cfg: c, seats, seed: seed(), lead: 3 });
  soloCourse = course; soloRaced = gp.races ? [...soloRaced, course] : [course];
  stage.start(view, { onTick: () => {
    if (!view.sim.over) return;
    soloRows = gp.add(view.sim.results(), (r) => (r.human ? 'me' : undefined)).map((r, i) => ({ ...r, name: r.human ? r.name : shortName(r.driver), place: i + 1, me: r.human }));
    // Suggest one they haven't raced yet.
    soloNext = COURSES.find((q) => !soloRaced.includes(q.id))?.id ?? course;
    go('soloResults');
  } });
  playSong(course);
  go('soloRace');
}
function soloResults(): Node[] {
  const gp = soloGp, { races } = gp, setup = (text: string) => h('button', { type: 'button', class: 'big', 'data-f': 'setup', onclick: () => go('solo') }, text);
  if (gp.over) {
    return [top(), h('main', {}, h('section', { class: 'pale' }, h('div', { class: 'in' }, finalTables(gp.standings((key) => (key === 'me' ? 1 : 0)), 1, soloCourse, soloRows)))),
      h('div', { class: 'bar' }, h('div', { class: 'in' }, setup('Change setup'), h('button', { type: 'button', class: 'go big', 'data-f': 'again', onclick: newSoloGp }, 'New GP')))];
  }
  return [top(), h('main', {}, h('section', { class: 'pale' }, h('div', { class: 'in' }, h('h1', {}, headline(soloRows)), h('p', {}, `${courseInfo(soloCourse).name}. Race ${races} of ${GP_RACES}.`), resultsTable(soloRows),
    h('h2', {}, 'Pick the next course'), coursePicker({ picked: soloNext, onpick: (id) => { soloNext = id; render(); } })))),
  h('div', { class: 'bar' }, h('div', { class: 'in' }, h('span', {}, `Next: ${courseInfo(soloNext).name}`), setup('End GP early'), h('button', { type: 'button', class: 'go big', 'data-f': 'next', onclick: () => startSolo(soloNext) }, nextLabel(races))))];
}
const nextLabel = (races: number) => (races === GP_RACES - 1 ? 'Final race' : 'Next race');
/** Who won the GP, the leaderboard and the last race. me is your number in the rows. */
function finalTables(rows: StandingRow[], me: number, course: CourseId, last: ResultLine[]): Node[] {
  const w = rows[0], who = w.human ? w.name : shortName(w.driver);
  return [h('div', { class: 'champ' }, ride(w.driver, w.kart), h('div', {}, h('h1', {}, w.member !== 0 && w.member === me ? 'You win the GP!' : `${who} wins the GP!`), h('p', {}, `${w.points} points over ${GP_RACES} races.`))),
    standingsTable(rows, me), h('h2', {}, `Race ${GP_RACES}: ${courseInfo(course).name}`), resultsTable(last)];
}
const headline = (rows: ResultLine[]) => { const m = rows.find((r) => r.me); return !m ? 'Results' : m.place === 1 ? 'You win!' : `You came ${m.place}${['st', 'nd', 'rd'][m.place - 1] ?? 'th'}`; };

// ---- race
function raceMenu() {
  if (dialogOpen()) return;
  const solo = screen === 'soloRace';
  stage.paused = solo;
  setRacing(false);
  openSettings({ title: solo ? 'Paused' : 'Menu', resume: 'Back to the race', leave: solo ? 'Quit race' : race && race.me >= 0 ? 'Leave room (a CPU takes your kart)' : 'Leave room', onLeave: () => (solo ? go('solo') : leave()) }, () => { stage.paused = false; if (screen === 'soloRace' || screen === 'race') setRacing(true); });
}
addEventListener('keydown', (e) => { if (e.code === 'Escape' && (screen === 'soloRace' || screen === 'race') && !dialogOpen()) { e.preventDefault(); raceMenu(); } });

function raceScreen(): Node[] {
  const btn = (a: Parameters<typeof press>[0], label: string, aria?: string) => {
    const off = () => { b.classList.remove('down'); release(a); };
    const b = h('button', { type: 'button', class: 'pad-' + a, 'aria-label': aria ?? label, onpointerdown: (e: PointerEvent) => { e.preventDefault(); touch.on = true; b.classList.add('down'); press(a); }, onpointerup: off, onpointercancel: off, onpointerleave: off, oncontextmenu: (e: Event) => e.preventDefault() }, label);
    return b;
  };
  return [h('main', { class: 'race' }, h('div', { class: 'screen' }, stage.el), h('button', { type: 'button', class: 'menu', onclick: raceMenu }, 'Menu'),
    h('div', { class: 'pad' }, btn('left', '<', 'Steer left'), btn('right', '>', 'Steer right'), btn('drift', 'Drift'), btn('item', 'Item', 'Use item'), btn('back', 'Throw back', 'Throw item backwards')))];
}

// ---- online
async function create() {
  busy = true; notice = ''; render();
  try { join(await createRoom()); } catch (e) { notice = e instanceof TypeError ? 'Could not reach the server. Check your internet and try again.' : (e as Error).message; render(); } finally { busy = false; }
}
function join(code: string) {
  notice = '';
  history.replaceState(null, '', '/r/' + code);
  linkCode = code;
  net = new Net(code, { name: cleanName(prefs.name), ...(picked ? { driver: prefs.driver, kart: prefs.kart } : {}) }, {
    room: onRoom, race: onRace,
    events: (l) => race?.onEvents(l),
    snapshot: (b) => race?.snapshot(b),
    toast: (m) => { if (m) toast(m); else pings(); },
    fatal: (c, m) => { net = null; room = null; race = null; notice = m; if (c === 'missing' || c === 'full') { linkCode = ''; history.replaceState(null, '', '/'); } go('title'); },
    status: (on) => { if (!on && screen !== 'race' && net) toast('Sorry my internet cut out. Reconnecting...'); },
  });
  go('joining');
}
function joiningScreen(): Node[] {
  return [top(), h('main', {}, h('section', { class: 'pale' }, h('div', { class: 'in' }, h('h1', {}, `Joining room ${net?.code ?? ''}`), h('p', {}, 'Hang on a second.'), h('button', { type: 'button', onclick: leave }, 'Cancel'))))];
}
function leave() { net?.leave(); net = null; room = null; race = null; linkCode = ''; history.replaceState(null, '', '/'); go('title'); }

function onRoom(r: RoomInfo) {
  room = r;
  const me = r.members.find((m) => m.id === net?.id);
  if (me) { net!.remember(me.driver, me.kart); prefs.driver = me.driver; prefs.kart = me.kart; picked = true; savePrefs(); }
  if (r.phase === 'race') return; // the race message puts us on the track
  if (race) { race = null; net!.racing = false; }
  if (screen !== 'room') go('room'); else render();
}
function onRace(r: RaceInfo) {
  race = new NetRace(r, net!);
  net!.racing = true;
  const view = race;
  stage.start(view, { note: () => (!net?.connected ? 'Sorry my internet cut out. Reconnecting...' : view.me < 0 ? `Watching ${view.karts[view.focus].human ? view.karts[view.focus].name : shortName(view.karts[view.focus].driver)}. You are in the next one.` : '') });
  playSong(r.course);
  go('race');
}
const myId = () => net?.id ?? 0;
const isHost = () => !!room && room.host === myId();

function pings() {
  if (screen === 'room' && net) app.querySelectorAll<HTMLElement>('[data-ping]').forEach((e) => { e.textContent = pingText(net!.pings[+e.dataset.ping!] ?? 0); });
}
const pingText = (n: number) => (n ? `${n} ms` : '');

let clock: ReturnType<typeof setInterval> | undefined;
function roomScreen(): Node[] {
  clearInterval(clock);
  const r = room!;
  return r.phase === 'vote' ? voteScreen(r) : r.phase === 'results' && r.results ? roomResults(r) : r.phase === 'final' && r.final ? finalScreen(r) : lobbyScreen(r);
}
const leaveBtn = () => h('button', { type: 'button', 'data-f': 'leave', onclick: leave }, 'Leave');

async function copyLink(e: Event) {
  const b = e.currentTarget as HTMLButtonElement, url = `${location.origin}/r/${room!.code}`;
  try { await navigator.clipboard.writeText(url); b.textContent = 'Copied! Paste it in Discord'; }
  catch { prompt('Copy this link:', url); }
  setTimeout(() => { if (b.isConnected) b.textContent = 'Copy link'; }, 2500);
}

function lobbyScreen(r: RoomInfo): Node[] {
  const me = r.members.find((m) => m.id === myId()), host = isHost(), n = r.members.length, cpus = racerCount(n, r.cfg) - n, s = startLabel(n, r.cfg);
  if (!me) return joiningScreen();
  const slots = r.members.map((m) => h('div', { class: 'slot' + (m.id === me.id ? ' you' : '') + (m.here ? '' : ' out') }, ride(m.driver, m.kart), h('b', {}, m.name),
    h('span', {}, [m.id === me.id ? 'You' : '', m.id === r.host ? 'Host' : ''].filter(Boolean).join(', ') || shortName(m.driver)),
    h('span', { class: 'small' }, m.here ? h('i', { 'data-ping': m.id }, pingText(m.ping)) : 'Tabbed out'), m.ready ? h('em', {}, 'Ready') : null));
  for (let i = 0; i < cpus; i++) slots.push(h('div', { class: 'slot cpu' }, h('b', {}, 'CPU'), h('span', {}, 'Fills this spot')));
  while (slots.length < MAX_PLAYERS) slots.push(h('div', { class: 'slot open' }, h('span', {}, 'Open')));
  const taken = new Map(r.members.filter((m) => m.id !== me.id).map((m) => [m.driver, m.name]));
  return [top(leaveBtn()), h('main', {},
    h('section', { class: 'dark' }, h('div', { class: 'in' }, h('div', { class: 'codeline' }, h('div', {}, h('span', { class: 'lab' }, 'Room code'), h('h1', { class: 'code' }, r.code)), h('button', { type: 'button', class: 'big sun', 'data-f': 'copy', onclick: copyLink }, 'Copy link')), h('div', { class: 'slots' }, slots))),
    h('section', { class: 'red' }, h('div', { class: 'in' }, h('h2', {}, 'Race settings'), h('p', {}, host ? 'You are the host, so these are yours to change. Everyone can see them.' : `Only the host can change these.`), configPanel(r.cfg, false, host ? (c) => net!.send({ t: 'cfg', c }) : null))),
    h('section', { class: 'pale' }, h('div', { class: 'in' }, pickers(taken, me.driver, me.kart, r.cfg.equal, (driver, kart) => net!.send({ t: 'pick', driver: driver ?? undefined, kart: kart ?? undefined }))))),
  h('div', { class: 'bar' }, h('div', { class: 'in' }, h('span', { id: 'why' }, host ? s.why + (s.ok ? ` ${GP_RACES} races, most points wins.` : '') : `Waiting for ${hostName(r)} to start.`),
    h('button', { type: 'button', class: 'big', 'data-f': 'ready', 'aria-pressed': String(me.ready), onclick: () => net!.send({ t: 'ready', on: !me.ready }) }, me.ready ? 'Ready!' : 'Ready?'),
    host ? h('button', { type: 'button', class: 'go big', 'data-f': 'startrace', disabled: !s.ok, 'aria-describedby': 'why', onclick: () => net!.send({ t: 'start' }) }, s.text) : null))];
}

function voteScreen(r: RoomInfo): Node[] {
  const host = isHost(), votes: Partial<Record<CourseId, DriverId[]>> = {};
  for (const [id, c] of Object.entries(r.vote!.votes)) { const m = r.members.find((q) => q.id === +id); if (m) (votes[c] ??= []).push(m.driver); }
  const left = h('span', { class: 'count' }), line = h('span'), tick = () => { const s = Math.max(0, Math.ceil((r.vote!.endsAt - (net?.now() ?? 0)) / 1000)); left.textContent = String(s); line.textContent = `Voting ends in ${s}.${host ? ' You are the host, so you can skip it and pick.' : ''}`; };
  tick(); clock = setInterval(tick, 200);
  return [top(leaveBtn()), h('main', {}, h('section', { class: 'pale' }, h('div', { class: 'in' }, h('div', { class: 'codeline' }, h('div', {}, h('h1', {}, 'Vote for a course'), h('p', {}, `Race ${r.races + 1} of ${GP_RACES}. One vote each. Ties are settled at random.`)), left),
    coursePicker({ picked: r.vote!.votes[myId()] ?? null, votes, onpick: (c) => net!.vote(c), host: host ? (course) => net!.send({ t: 'course', course }) : undefined })))),
  h('div', { class: 'bar' }, h('div', { class: 'in' }, line, host ? h('button', { type: 'button', class: 'big', 'data-f': 'back', onclick: () => net!.send({ t: 'room' }) }, r.races ? 'End GP early' : 'Back to room') : null))];
}

const hostName = (r: RoomInfo) => r.members.find((m) => m.id === r.host)?.name ?? 'the host';
const roomRows = (r: RoomInfo): ResultLine[] => r.results!.map((q, i) => ({ ...q, name: q.human ? q.name : shortName(q.driver), place: i + 1, me: q.member !== 0 && q.member === myId() }));
function roomResults(r: RoomInfo): Node[] {
  const host = isHost(), rows = roomRows(r);
  const s = startLabel(r.members.length, r.cfg);
  return [top(leaveBtn()), h('main', {}, h('section', { class: 'pale' }, h('div', { class: 'in' }, h('h1', {}, headline(rows)), h('p', {}, `${r.course ? courseInfo(r.course).name + '. ' : ''}Race ${r.races} of ${GP_RACES}.`), resultsTable(rows)))),
    h('div', { class: 'bar' }, h('div', { class: 'in' }, host ? [h('span', {}, s.ok ? '' : s.why), h('button', { type: 'button', class: 'big', 'data-f': 'toroom', onclick: () => net!.send({ t: 'room' }) }, 'End GP early'), h('button', { type: 'button', class: 'go big', 'data-f': 'next', disabled: !s.ok, onclick: () => net!.send({ t: 'next' }) }, nextLabel(r.races))]
      : h('span', {}, `Waiting for ${hostName(r)} to pick what is next.`)))];
}

/** After the last race: who won the GP, then everyone goes back to the room. */
function finalScreen(r: RoomInfo): Node[] {
  const { rows, endsAt } = r.final!;
  const line = h('span'), tick = () => { line.textContent = `Back to the room in ${Math.max(0, Math.ceil((endsAt - (net?.now() ?? 0)) / 1000))}.`; };
  tick(); clock = setInterval(tick, 200);
  return [top(leaveBtn()), h('main', {}, h('section', { class: 'pale' }, h('div', { class: 'in' },
    finalTables(rows, myId(), r.course!, roomRows(r))))),
  h('div', { class: 'bar' }, h('div', { class: 'in' }, line, isHost() ? h('button', { type: 'button', class: 'go big', 'data-f': 'toroom', onclick: () => net!.send({ t: 'room' }) }, 'Back to room') : null))];
}

// ---- go
void loadAtlas().then(() => {
  stage = new Stage();
  // For the automated tests: read only, nothing in the game depends on it.
  Object.defineProperty(window, '__fhgp', { value: { get stage() { return stage; }, get net() { return net; }, get room() { return room; }, get race() { return race; }, get screen() { return screen; } } });
  document.body.classList.toggle('touch', touch.on);
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { touch.on = true; document.body.classList.add('touch'); stage.fit(); } }, { capture: true });
  // Refreshed the page mid-room: go straight back in.
  if (linkCode && savedToken(linkCode)) join(linkCode); else go('title');
}).catch((e: Error) => { app.textContent = e.message + '. Refresh to try again.'; });
