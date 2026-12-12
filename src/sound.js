// Mute = CrazyGames muteAudio setting OR an ad playing (both from cg) OR the player's own
// toggle. The site setting always wins: the toggle can't unmute it. Music has its own toggle.
import cg from '@cg';
import { getSave, persist } from './save.js';

let game = null;
let music = null;

function apply() {
  if (game) game.sound.mute = isMuted();
}

export function initSound(g) {
  game = g;
  cg.onMuteChange(apply);
  cg.suspendAudioWhenHidden(() => game.sound.context);
  // Phaser unlocks WebAudio on the first gesture. iOS can suspend the context again later
  // (calls, app switch), so resume it on every touchend / click.
  const resume = () => {
    const ctx = game.sound.context;
    if (ctx && ctx.state !== 'running' && !isMuted()) ctx.resume().catch(() => {});
  };
  for (const ev of ['touchend', 'click', 'keydown']) window.addEventListener(ev, resume, { passive: true });
  apply();
}

export const isMuted = () => cg.isMuted() || !getSave().settings.sfx;
export const isSiteMuted = () => !!cg.settings.muteAudio;
export const musicOn = () => getSave().settings.music > 0;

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

/** Start/stop the music loop to match the setting. Safe to call often. */
export function syncMusic() {
  if (!game || !game.cache.audio.exists('music')) return;
  if (!music) music = game.sound.add('music', { loop: true, volume: 0 });
  const vol = getSave().settings.music * 0.5;
  if (vol > 0) {
    if (!music.isPlaying) music.play();
    music.setVolume(vol);
  } else if (music.isPlaying) {
    music.stop();
  }
}

/** Duck the music under a jingle. */
export function duckMusic(ms = 1800) {
  if (!music || !music.isPlaying) return;
  const vol = getSave().settings.music * 0.5;
  music.setVolume(vol * 0.25);
  setTimeout(() => music && music.isPlaying && music.setVolume(getSave().settings.music * 0.5), ms);
}

let lastAt = {};
/** Play a sound; the same key at most once every `gap` ms (many snaps at once stay pleasant). */
export function sfx(scene, key, opts = {}, gap = 40) {
  if (!scene.cache.audio.exists(key)) return;
  const now = performance.now();
  if (now - (lastAt[key] || 0) < gap) return;
  lastAt[key] = now;
  scene.sound.play(key, { volume: 0.7, ...opts });
}

export function haptic(ms = 10) {
  if (getSave().settings.haptics && navigator.vibrate) navigator.vibrate(ms);
}
