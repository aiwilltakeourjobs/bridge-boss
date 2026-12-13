// The engine choice is part of the brief: This Bridge Will Collapse runs on PixiJS with our own physics,
// never Phaser, Matter.js or Planck (so it doesn't look or feel like our other games).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(path.join(dir, d.name)) : [path.join(dir, d.name)]));
}

test('no Phaser, Matter.js or Planck anywhere: PixiJS + our own solver', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  assert.ok(deps.includes('pixi.js'), 'pixi.js is a dependency');
  for (const bad of ['phaser', 'matter-js', 'planck', 'planck-js']) assert.ok(!deps.includes(bad), `${bad} must not be a dependency`);
  for (const f of files(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'))) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!/from\s+['"](phaser|matter-js|planck(-js)?)['"]/.test(src), `${path.relative(ROOT, f)} imports a banned engine`);
  }
});

test('no Fredoka or Kenney UI images: the look is our own', () => {
  const all = files(path.join(ROOT, 'src')).concat(files(path.join(ROOT, 'public')));
  assert.ok(!all.some((f) => /fredoka/i.test(f)), 'no Fredoka files');
  assert.ok(!all.some((f) => /\.(png|jpe?g|webp)$/i.test(f)), 'no image files: art and icons are drawn in code');
});
