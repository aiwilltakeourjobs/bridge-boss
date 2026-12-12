#!/usr/bin/env node
// Every sound in Bridge Boss is synthesised here: no sample packs, nothing shared with our
// other games. Seeded noise, so running it again gives the same files.
//
//   node tools/gen-sounds.mjs      -> public/assets/audio/*.ogg + *.m4a, public/assets/music/workshop.m4a + .mp3
//
// Needs ffmpeg (native vorbis encoder, AAC, libmp3lame). Our own work, CC0.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SR = 44100;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- tools

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const noise = () => rnd() * 2 - 1;
const buf = (sec) => new Float32Array(Math.ceil(sec * SR));
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));

function mixInto(out, src, at = 0, gain = 1) {
  const o = Math.round(at * SR);
  for (let i = 0; i < src.length && o + i < out.length; i++) out[o + i] += src[i] * gain;
  return out;
}

/** RBJ biquad, in place. type: lp | hp | bp. f may be a function of time. */
function biquad(x, type, f, q = 0.7) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const fc = typeof f === 'function' ? f(i / SR) : f;
    const w = (TAU * Math.min(fc, SR * 0.45)) / SR, cw = Math.cos(w), al = Math.sin(w) / (2 * q);
    let b0, b1, b2;
    if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al, a1 = -2 * cw, a2 = 1 - al;
    const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
    x[i] = y;
  }
  return x;
}

/** A struck bar: a few partials with their own decay (marimba, chime, clang). */
function bar(freq, sec, partials, gain = 1) {
  const out = buf(sec);
  for (const [ratio, amp, decay] of partials) {
    const f = freq * ratio;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR;
      out[i] += Math.sin(TAU * f * t) * amp * env(t, 0.002, decay) * gain;
    }
  }
  return out;
}

/** Karplus-Strong pluck (rope twang, bass). bend: pitch multiplier per second. */
function pluck(freq, sec, { damp = 0.996, bright = 0.5, bend = 1 } = {}) {
  const out = buf(sec);
  let N = Math.round(SR / freq);
  const line = new Float32Array(Math.round(SR / (freq * Math.min(1, bend))) + 4);
  for (let i = 0; i < N; i++) line[i] = noise();
  let p = 0, last = 0;
  for (let i = 0; i < out.length; i++) {
    if (bend !== 1) N = Math.max(2, Math.min(line.length - 1, Math.round(SR / (freq * Math.pow(bend, i / SR)))));
    const v = line[p % N];
    const nv = damp * (bright * v + (1 - bright) * last);
    last = v;
    line[p % N] = nv;
    out[i] = v;
    p++;
  }
  return out;
}

function normalize(x, peak = 0.9) {
  let m = 0;
  for (const v of x) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}

function fade(x, inSec = 0.002, outSec = 0.02) {
  const a = Math.round(inSec * SR), b = Math.round(outSec * SR);
  for (let i = 0; i < a && i < x.length; i++) x[i] *= i / a;
  for (let i = 0; i < b && i < x.length; i++) x[x.length - 1 - i] *= i / b;
  return x;
}

function wav(file, x, channels = 1) {
  const n = x.length;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(channels, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 2 * channels, 28); b.writeUInt16LE(2 * channels, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  fs.writeFileSync(file, b);
}

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-snd-'));
const ff = (...a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

function sfxOut(name, x) {
  fade(normalize(x, 0.85));
  const w = path.join(TMP, `${name}.wav`);
  wav(w, x);
  const dir = path.join(ROOT, 'public/assets/audio');
  fs.mkdirSync(dir, { recursive: true });
  ff('-i', w, '-c:a', 'vorbis', '-strict', '-2', '-q:a', '5', '-ac', '2', path.join(dir, `${name}.ogg`));
  ff('-i', w, '-c:a', 'aac', '-b:a', '96k', path.join(dir, `${name}.m4a`));
  console.log('sfx', name, (x.length / SR).toFixed(2) + 's');
}

// ---------------------------------------------------------------- effects

// build: a wooden peg tapped home (three pitches so repeats don't drone)
[[740, 1], [830, 2], [660, 3]].forEach(([f, i]) => {
  const x = bar(f, 0.22, [[1, 1, 0.045], [2.76, 0.35, 0.02], [5.4, 0.12, 0.01]]);
  const click = buf(0.02);
  for (let k = 0; k < click.length; k++) click[k] = noise() * env(k / SR, 0.0005, 0.003);
  biquad(click, 'hp', 2500);
  mixInto(x, click, 0, 0.6);
  sfxOut(`build${i}`, x);
});

// click: a soft pencil tick for buttons
{
  const x = bar(1900, 0.08, [[1, 1, 0.012], [1.5, 0.3, 0.008]]);
  sfxOut('click', x);
}

// erase: a quick rubber squeak sliding down
{
  const x = buf(0.22);
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const f = 900 - 2600 * t;
    ph += (TAU * f) / SR;
    x[i] = (Math.sin(ph) + 0.3 * Math.sin(ph * 2)) * env(t, 0.01, 0.06) + noise() * 0.08 * env(t, 0.005, 0.05);
  }
  sfxOut('erase', biquad(x, 'lp', 3000));
}

// error: a low double buzz
{
  const x = buf(0.32);
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const f = t < 0.15 ? 190 : 150;
    const sq = Math.sign(Math.sin(TAU * f * t)) * 0.5 + Math.sin(TAU * f * t) * 0.5;
    x[i] = sq * (t < 0.15 ? env(t, 0.005, 0.06) : env(t - 0.16, 0.005, 0.07));
  }
  sfxOut('error', biquad(x, 'lp', 1400));
}

// go: an engine revving up plus a whoosh
{
  const x = buf(0.9);
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const f = 55 + 120 * Math.pow(t / 0.9, 0.7);
    ph += (TAU * f) / SR;
    const saw = 2 * ((ph / TAU) % 1) - 1;
    x[i] = saw * 0.6 * env(t, 0.06, 0.5);
  }
  biquad(x, 'lp', (t) => 300 + 1800 * t);
  const wh = buf(0.9);
  for (let i = 0; i < wh.length; i++) wh[i] = noise() * Math.sin((Math.PI * i) / wh.length) * 0.5;
  biquad(wh, 'bp', (t) => 400 + 3000 * t, 1.2);
  mixInto(x, wh, 0, 0.8);
  sfxOut('go', x);
}

// snap_wood: a dry crack with a splintering tail and a thump
{
  const x = buf(0.6);
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    x[i] = noise() * (env(t, 0.0005, 0.012) + 0.25 * env(t, 0.002, 0.12) * (rnd() < 0.25 ? 1 : 0.2));
  }
  biquad(x, 'hp', 900);
  biquad(x, 'bp', 2600, 0.6);
  mixInto(x, bar(95, 0.35, [[1, 1, 0.08], [1.6, 0.5, 0.05]]), 0, 0.9);
  for (let k = 0; k < 9; k++) {
    // splinters
    const c = buf(0.02);
    for (let i = 0; i < c.length; i++) c[i] = noise() * env(i / SR, 0.0005, 0.004);
    mixInto(x, biquad(c, 'hp', 3000), 0.03 + rnd() * 0.3, 0.5 * (1 - k / 10));
  }
  sfxOut('snap_wood', x);
}

// snap_steel: a ringing clang (inharmonic partials) with a sharp ping
{
  const x = bar(310, 1.4, [[1, 1, 0.45], [2.32, 0.7, 0.3], [4.25, 0.5, 0.18], [6.63, 0.35, 0.1], [9.1, 0.2, 0.05]]);
  const hit = buf(0.03);
  for (let i = 0; i < hit.length; i++) hit[i] = noise() * env(i / SR, 0.0003, 0.004);
  mixInto(x, biquad(hit, 'hp', 2000), 0, 1.2);
  sfxOut('snap_steel', x);
}

// snap_rope: a whip crack and a low twang that drops in pitch
{
  const x = pluck(130, 0.8, { damp: 0.995, bright: 0.6, bend: 0.55 });
  for (let i = 0; i < x.length; i++) x[i] *= env(i / SR, 0.001, 0.25);
  const whip = buf(0.05);
  for (let i = 0; i < whip.length; i++) whip[i] = noise() * env(i / SR, 0.0005, 0.008);
  mixInto(x, biquad(whip, 'hp', 3500), 0, 1.4);
  sfxOut('snap_rope', x);
}

// crunch: the bridge crumbling, many small grains
{
  const x = buf(0.7);
  for (let k = 0; k < 60; k++) {
    const g = buf(0.03);
    const f = 400 + rnd() * 2500;
    for (let i = 0; i < g.length; i++) g[i] = noise() * env(i / SR, 0.001, 0.006);
    biquad(g, 'bp', f, 2);
    mixInto(x, g, Math.pow(rnd(), 1.5) * 0.6, 1 - k / 70);
  }
  sfxOut('crunch', x);
}

// splash: a fat plunge, a hiss that darkens, then droplets
{
  const x = buf(1.3);
  for (let i = 0; i < x.length; i++) x[i] = noise() * env(i / SR, 0.008, 0.28);
  biquad(x, 'lp', (t) => 5000 * Math.exp(-t * 3) + 300);
  mixInto(x, bar(70, 0.4, [[1, 1, 0.09]]), 0, 0.9);
  for (let k = 0; k < 14; k++) {
    const f = 900 + rnd() * 1600;
    const d = buf(0.08);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / SR;
      ph += (TAU * f * (1 + t * 6)) / SR;
      d[i] = Math.sin(ph) * env(t, 0.002, 0.02);
    }
    mixInto(x, d, 0.18 + rnd() * 0.9, 0.25);
  }
  sfxOut('splash', x);
}

// star: a bright glass chime
{
  const x = bar(1568, 0.9, [[1, 1, 0.35], [2.0, 0.4, 0.2], [3.01, 0.25, 0.12], [4.17, 0.1, 0.06]]);
  sfxOut('star', x);
}

// marimba voice for the jingles and the music
const marimba = (f, sec = 0.9, g = 1) => bar(f, sec, [[1, 1, 0.32], [3.93, 0.32, 0.06], [9.2, 0.06, 0.015]], g);
const note = (n) => 440 * Math.pow(2, (n - 69) / 12);

// win: a rising marimba run into a chord
{
  const x = buf(2.0);
  const seq = [[72, 0], [76, 0.1], [79, 0.2], [84, 0.3], [83, 0.45], [84, 0.6]];
  for (const [n, t] of seq) mixInto(x, marimba(note(n), 1.2), t, 0.8);
  for (const n of [72, 76, 79, 84]) mixInto(x, marimba(note(n), 1.3), 0.78, 0.45);
  mixInto(x, marimba(note(48), 1.3), 0.78, 0.7);
  sfxOut('win', x);
}

// lose: a sad, sliding three-note "wah wah wah"
{
  const x = buf(1.8);
  const notes = [[64, 0, 0.35], [63, 0.38, 0.35], [62, 0.76, 0.9]];
  for (const [n, t0, dur] of notes) {
    const seg = buf(dur + 0.1);
    let ph = 0;
    for (let i = 0; i < seg.length; i++) {
      const t = i / SR;
      const bend = t0 > 0.7 ? Math.pow(2, (-1.5 * Math.min(1, t / dur)) / 12) : 1;
      const f = note(n - 12) * bend * (1 + 0.012 * Math.sin(TAU * 5.5 * t));
      ph += (TAU * f) / SR;
      const saw = 2 * ((ph / TAU) % 1) - 1;
      seg[i] = saw * env(t, 0.03, dur * 0.7);
    }
    biquad(seg, 'lp', (t) => 500 + 900 * Math.exp(-t * 6));
    mixInto(x, seg, t0, 0.8);
  }
  sfxOut('lose', x);
}

// ---------------------------------------------------------------- music: "Workshop" loop
// 100 BPM, 16 bars, F major: a marimba melody over plucked bass and soft shaker.
{
  const bpm = 100, beat = 60 / bpm, bars = 16, sec = bars * 4 * beat;
  const L = buf(sec + 2), R = buf(sec + 2);
  const chords = [[53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53]]; // F C Dm Bb
  const scale = [65, 67, 69, 72, 74, 77, 79, 81];
  seed = 777;
  for (let b = 0; b < bars; b++) {
    const ch = chords[b % 4];
    const t0 = b * 4 * beat;
    // bass: root on 1, fifth on 3, a pickup on 4&
    const root = ch[0] - 12;
    mixInto(L, pluck(note(root), 1.2, { damp: 0.993, bright: 0.3 }), t0, 0.5);
    mixInto(R, pluck(note(root), 1.2, { damp: 0.993, bright: 0.3 }), t0, 0.5);
    mixInto(L, pluck(note(root + 7), 0.9, { damp: 0.993, bright: 0.3 }), t0 + 2 * beat, 0.35);
    mixInto(R, pluck(note(root + 7), 0.9, { damp: 0.993, bright: 0.3 }), t0 + 2 * beat, 0.35);
    // chord pad: soft marimba rolls on beats 2 and 4
    for (const beatN of [1, 3]) {
      ch.forEach((n, k) => {
        const v = marimba(note(n + 12), 0.8, 0.18);
        mixInto(k % 2 ? L : R, v, t0 + beatN * beat + k * 0.03, 1);
      });
    }
    // melody: a seeded walk on the scale, eighth notes with rests; bars 13-16 repeat 1-4
    const src = b >= 12 ? b - 12 : b;
    seed = 1000 + src * 17;
    let idx = 2 + (src % 3);
    for (let e = 0; e < 8; e++) {
      if (rnd() < (e % 2 ? 0.55 : 0.25)) continue;
      idx = Math.max(0, Math.min(scale.length - 1, idx + Math.round((rnd() - 0.5) * 3.2)));
      const n = scale[idx];
      // land on a chord tone on the downbeat
      const fit = e === 0 ? ch.map((c) => c + 24).reduce((a, c) => (Math.abs(c - n) < Math.abs(a - n) ? c : a)) : n;
      const v = marimba(note(fit), 0.9, 0.42);
      const pan = 0.5 + 0.3 * Math.sin(e + b);
      mixInto(L, v, t0 + e * (beat / 2), 1 - pan * 0.6);
      mixInto(R, v, t0 + e * (beat / 2), 0.4 + pan * 0.6);
    }
    // shaker on the off-beats (bars 5+)
    if (b >= 4) {
      for (let e = 1; e < 8; e += 2) {
        const s = buf(0.06);
        for (let i = 0; i < s.length; i++) s[i] = noise() * env(i / SR, 0.004, 0.015);
        biquad(s, 'hp', 6000);
        mixInto(L, s, t0 + e * (beat / 2), 0.1);
        mixInto(R, s, t0 + e * (beat / 2) + 0.004, 0.1);
      }
    }
  }
  // fold the tail back onto the start so the loop is seamless
  const n = Math.round(sec * SR);
  for (let i = n; i < L.length; i++) { L[i - n] += L[i]; R[i - n] += R[i]; }
  const outL = L.subarray(0, n), outR = R.subarray(0, n);
  let m = 0;
  for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(outL[i]), Math.abs(outR[i]));
  const st = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { st[2 * i] = (outL[i] / m) * 0.8; st[2 * i + 1] = (outR[i] / m) * 0.8; }
  const w = path.join(TMP, 'music.wav');
  wav(w, st, 2);
  const dir = path.join(ROOT, 'public/assets/music');
  fs.mkdirSync(dir, { recursive: true });
  ff('-i', w, '-c:a', 'aac', '-b:a', '112k', path.join(dir, 'workshop.m4a'));
  ff('-i', w, '-c:a', 'libmp3lame', '-b:a', '112k', path.join(dir, 'workshop.mp3'));
  console.log('music workshop', sec.toFixed(1) + 's');
}

fs.rmSync(TMP, { recursive: true, force: true });
