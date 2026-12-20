import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RINGS, createState, hop, drop, step } from '../logic.js';

test('hop moves out one ring and wraps from outermost to innermost', () => {
  const s = createState();
  hop(s); assert.equal(s.ring, 1);
  s.ring = RINGS - 1; hop(s); assert.equal(s.ring, 0);
});

test('drop moves in one ring and stays at innermost', () => {
  const s = createState();
  s.ring = 1; drop(s); assert.equal(s.ring, 0);
  drop(s); assert.equal(s.ring, 0);
});

test('comet on player ring and angle ends the run', () => {
  const s = createState();
  s.comets = [{ ring: 0, angle: 0, dir: 1, speed: 0 }];
  assert.equal(step(s, 0.01).hit, true);
  assert.equal(s.over, true);
});

test('comet on another ring at same angle does not hit', () => {
  const s = createState();
  s.comets = [{ ring: 1, angle: 0, dir: 1, speed: 0 }];
  assert.equal(step(s, 0.01).hit, false);
  assert.equal(s.over, false);
});

test('comet across the angle wrap still hits', () => {
  const s = createState();
  s.angle = 2 * Math.PI - 0.05;
  s.comets = [{ ring: 0, angle: 0.05, dir: 1, speed: 0 }];
  assert.equal(step(s, 0.001).hit, true);
});

test('dust at player position is collected for one point', () => {
  const s = createState();
  s.dust = [{ ring: 0, angle: 0 }];
  assert.equal(step(s, 0.01).collected, 1);
  assert.equal(s.score, 1);
  assert.equal(s.dust.length, 0);
});

test('huge dt is clamped to 0.05 s', () => {
  const s = createState();
  step(s, 5);
  assert.equal(s.time, 0.05);
});

test('step on a finished run changes nothing', () => {
  const s = createState();
  s.over = true;
  const before = JSON.stringify(s);
  step(s, 0.02);
  assert.equal(JSON.stringify(s), before);
});

test('spawned comets never start near the player on its ring', () => {
  for (let seed = 0; seed < 200; seed++) {
    const s = createState();
    s.spawnIn = 0;
    let x = seed / 200;
    step(s, 0.01, () => (x = (x * 9301 + 0.49297) % 1));
    for (const c of s.comets) {
      if (c.ring !== s.ring) continue;
      const d = Math.abs(((c.angle - s.angle + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
      assert.ok(d >= 0.6, `comet ${d} rad from player`);
    }
  }
});
