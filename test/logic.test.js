import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RINGS, RADII, LEVELS, createState, hop, drop, step, threat } from '../logic.js';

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

test('a comet spawned on the player ring is at least 0.7 s from contact, on every level', () => {
  const TAU = 2 * Math.PI;
  for (let seed = 0; seed < 1500; seed++) {
    const s = createState(Object.keys(LEVELS)[seed % 3]);
    s.time = (seed % 10) * 10; // early and late game speeds
    s.spawnIn = 0;
    let x = seed / 500;
    step(s, 0.001, () => (x = (x * 9301 + 0.49297) % 1));
    for (const c of s.comets) {
      if (c.ring !== s.ring) continue;
      const v = c.dir * c.speed - s.speed; // comet speed relative to player
      const g = (((c.angle - s.angle) % TAU) + TAU) % TAU; // comet ahead of player by g
      const dist = v < 0 ? g : TAU - g;
      const ttc = (dist - 0.2) / Math.abs(v);
      assert.ok(ttc >= 0.7, `time to contact ${ttc.toFixed(2)} s`);
    }
  }
});

test('a freshly spawned comet cannot hit during its fade-in', () => {
  const s = createState();
  s.comets = [{ ring: 0, angle: 0, dir: 1, speed: 0, age: 0 }];
  assert.equal(step(s, 0.01).hit, false);
});

test('hit distance matches on-screen size: same angle hits inner ring, misses outer', () => {
  const inner = createState();
  inner.comets = [{ ring: 0, angle: 0.12, dir: 1, speed: 0 }];
  assert.equal(step(inner, 0.0001).hit, true);
  const outer = createState();
  outer.ring = RINGS - 1;
  outer.comets = [{ ring: RINGS - 1, angle: 0.12, dir: 1, speed: 0 }];
  assert.equal(step(outer, 0.0001).hit, false);
  assert.equal(RADII.length, RINGS);
});

test('unknown level falls back to normal', () => {
  assert.equal(createState('nightmare').level, 'normal');
  assert.equal(createState().level, 'normal');
});

test('hard is faster and spawns more comets than easy', () => {
  const run = (level) => {
    const s = createState(level); let spawned = 0, x = 0.3;
    const rand = () => (x = (x * 9301 + 0.49297) % 1);
    for (let i = 0; i < 3000; i++) { const n = s.comets.length; step(s, 0.02, rand); s.over = false; spawned += Math.max(0, s.comets.length - n); }
    return { speed: s.speed, spawned };
  };
  const easy = run('easy'), hard = run('hard');
  assert.ok(hard.speed > easy.speed);
  assert.ok(hard.spawned > easy.spawned, `hard ${hard.spawned} vs easy ${easy.spawned}`);
});

test('threat reports time to the nearest comet on the player ring only', () => {
  const s = createState();
  assert.equal(threat(s), Infinity);
  s.comets = [{ ring: 1, angle: 0.5, dir: -1, speed: 1 }];
  assert.equal(threat(s), Infinity);
  s.comets.push({ ring: 0, angle: 0.5, dir: -1, speed: 1 });
  const t = threat(s);
  assert.ok(t > 0 && t < 0.5, `ttc ${t}`);
});
