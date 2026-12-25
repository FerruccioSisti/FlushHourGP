import musicInfo from '../../assets/audio/music.json';
import type { CourseId } from '../shared/data';
import { settings, onSettings } from './settings';

const files = import.meta.glob('../../assets/audio/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export type Song = CourseId | 'lobby';
let ac: AudioContext | null = null, musicGain: GainNode, soundGain: GainNode;
let src: AudioBufferSourceNode | null = null, playing: Song | null = null, wanted: Song | null = null;
const loaded = new Map<Song, Promise<AudioBuffer>>();

function levels() {
  if (!ac) return;
  musicGain.gain.value = 0.45 * settings.music;
  soundGain.gain.value = 1.25 * settings.sound;
}
onSettings(levels);

/** Browsers only allow sound after a click or key press. */
function unlock() {
  if (!ac) {
    try { ac = new AudioContext(); } catch { return; }
    musicGain = ac.createGain(); musicGain.connect(ac.destination);
    soundGain = ac.createGain(); soundGain.connect(ac.destination);
    levels();
  }
  if (ac.state === 'suspended') void ac.resume();
  void sync();
}
for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, unlock, { capture: true });

export function playSong(s: Song | null) { wanted = s; void sync(); }

async function sync() {
  if (!ac || playing === wanted) return;
  const id = wanted;
  playing = id;
  if (src) { src.stop(); src = null; }
  if (!id) return;
  const info = musicInfo.tracks[id];
  try {
    if (!loaded.has(id)) loaded.set(id, fetch(files[`../../assets/audio/${info.file}`]).then((r) => r.arrayBuffer()).then((b) => ac!.decodeAudioData(b)));
    const buf = await loaded.get(id)!;
    if (playing !== id || src) return;
    src = ac.createBufferSource();
    src.buffer = buf; src.loop = true; src.loopStart = info.loopStart; src.loopEnd = info.loopEnd;
    src.connect(musicGain); src.start(0, info.loopStart);
  } catch (e) {
    loaded.delete(id);
    if (playing === id) playing = null;
    console.warn('Music could not load', e);
  }
}

// The demo's effects: [from Hz, to Hz, seconds] played one after another.
const SFX = {
  tick: [[440, 440, 0.12]], go: [[880, 880, 0.35]], box: [[660, 990, 0.08], [990, 1320, 0.1]], boost: [[200, 900, 0.3]], shot: [[900, 250, 0.2]], hit: [[300, 60, 0.35]],
  gold: [[523, 523, 0.08], [659, 659, 0.08], [784, 784, 0.08], [1047, 1047, 0.2]], lap: [[784, 784, 0.1], [1047, 1047, 0.2]],
  win: [[523, 523, 0.12], [659, 659, 0.12], [784, 784, 0.12], [1047, 1047, 0.4]], good: [[700, 1200, 0.15]], off: [[500, 40, 0.5]], crash: [[180, 40, 0.22], [90, 30, 0.25]],
  fly: [[300, 1400, 0.5]], hair: [[160, 90, 0.3]], click: [[520, 700, 0.05]],
} satisfies Record<string, number[][]>;
export type Sfx = keyof typeof SFX;

export function sfx(name: Sfx) {
  if (!ac || ac.state !== 'running' || !settings.sound) return;
  let t = ac.currentTime;
  for (const [a, b, d] of SFX[name]) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, b), t + d);
    g.gain.setValueAtTime(0.07, t); g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(g).connect(soundGain); o.start(t); o.stop(t + d);
    t += d;
  }
}
/** Julian's guitar kart plays a power chord when it boosts. */
export function powerChord() {
  if (!ac || ac.state !== 'running' || !settings.sound) return;
  const t = ac.currentTime;
  for (const f of [165, 247, 330]) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sawtooth'; o.frequency.value = f;
    g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    o.connect(g).connect(soundGain); o.start(t); o.stop(t + 0.6);
  }
}
