// Sound on plain WebAudio. Every sound and the music loop are made for this game
// (tools/gen-sounds.mjs). Mute = the CrazyGames muteAudio setting OR an ad playing (both from
// cg) OR the player's own toggle; the site setting always wins. Music has its own toggle.
//
// iOS starts an AudioContext suspended and can suspend it again later (calls, app switch), so
// a resume runs on every touchend / click / key. The context is suspended while the tab is
// hidden (cg.suspendAudioWhenHidden).
import cg from '@cg';
import { getSave, persist } from './save.js';

export const SOUNDS = ['build1', 'build2', 'build3', 'click', 'crunch', 'erase', 'error', 'go', 'lose', 'snap_rope', 'snap_steel', 'snap_wood', 'splash', 'star', 'win'];

const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
let ctx = null;
let master = null; // mute gain
let musicGain = null;
let musicSrc = null;
const buffers = new Map();

export const isMuted = () => cg.isMuted() || !getSave().settings.sfx;
export const isSiteMuted = () => !!cg.settings?.muteAudio;
export const musicOn = () => getSave().settings.music > 0;

function apply() {
  if (master) master.gain.setTargetAtTime(isMuted() ? 0 : 1, ctx.currentTime, 0.02);
}

export function initSound() {
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0;
  musicGain.connect(master);
  cg.onMuteChange(apply);
  cg.suspendAudioWhenHidden(() => ctx);
  const resume = () => {
    if (ctx.state !== 'running' && !isMuted() && !document.hidden) ctx.resume().catch(() => {});
  };
  for (const ev of ['touchend', 'click', 'keydown', 'pointerup']) window.addEventListener(ev, resume, { passive: true, capture: true });
  apply();
}

/** Load every sound (and the music) as ogg, or m4a where ogg can't play (Safari). */
export async function loadSounds(onProgress) {
  if (!ctx) return;
  const ogg = new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== '';
  const list = SOUNDS.map((k) => [k, `assets/audio/${k}.${ogg ? 'ogg' : 'm4a'}`]);
  list.push(['music', 'assets/music/workshop.mp3']); // mp3 decodes everywhere
  let done = 0;
  await Promise.all(list.map(async ([key, url]) => {
    try {
      const res = await fetch(url);
      const data = await res.arrayBuffer();
      const buf = await new Promise((ok, bad) => ctx.decodeAudioData(data, ok, bad));
      buffers.set(key, buf);
    } catch (e) {
      console.warn('sound failed to load:', key, e?.message || e);
    }
    onProgress?.(++done / list.length);
  }));
}

export function toggleSound() {
  const s = getSave();
  s.settings.sfx = !s.settings.sfx;
  persist();
  apply();
}

export function toggleMusic() {
  const s = getSave();
  s.settings.music = s.settings.music > 0 ? 0 : 0.5;
  persist();
  syncMusic();
}

const musicVol = () => getSave().settings.music * 0.5;

/** Start/stop the music loop to match the setting. Safe to call often. */
export function syncMusic() {
  if (!ctx || !buffers.has('music')) return;
  const vol = musicVol();
  if (vol > 0 && !musicSrc) {
    musicSrc = ctx.createBufferSource();
    musicSrc.buffer = buffers.get('music');
    musicSrc.loop = true;
    musicSrc.connect(musicGain);
    musicSrc.start();
  } else if (vol === 0 && musicSrc) {
    musicSrc.stop();
    musicSrc.disconnect();
    musicSrc = null;
  }
  musicGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.3);
}

/** Duck the music under a jingle. */
export function duckMusic(ms = 1800) {
  if (!musicSrc) return;
  musicGain.gain.setTargetAtTime(musicVol() * 0.25, ctx.currentTime, 0.08);
  setTimeout(() => musicSrc && musicGain.gain.setTargetAtTime(musicVol(), ctx.currentTime, 0.4), ms);
}

const lastAt = {};
/** Play a sound; the same key at most once every `gap` ms (many snaps at once stay pleasant). */
export function sfx(key, { volume = 0.7, rate = 1 } = {}, gap = 40) {
  const buf = buffers.get(key);
  if (!buf || !ctx || ctx.state !== 'running' || isMuted()) return;
  const now = performance.now();
  if (now - (lastAt[key] || 0) < gap) return;
  lastAt[key] = now;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = volume;
  src.connect(g).connect(master);
  src.start();
}

export function haptic(ms = 10) {
  if (getSave().settings.haptics && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(ms);
}
