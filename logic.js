// Pure game rules for Orbit Hop: no DOM, so they run under node --test.
export const RINGS = 3;
const TAU = Math.PI * 2;
export const RADII = [0.18, 0.29, 0.4]; // ring radius as a share of the short screen side
const HIT_R = 0.04; // moon + comet drawn radius, same units: hits match what the player sees
const DUST_R = 0.05;
const ITEM_R = 0.05;
const GRACE = 0.4; // s: a new comet fades in and cannot hit yet
const MIN_TTC = 0.7; // s: a comet spawned on the player's ring is at least this far from contact
export const COMBO_WINDOW = 2; // s between pickups to keep a combo going
export const COMBO_MAX = 5;
const NEAR = 2.4; // a comet within this many hit-widths counts as a near miss once it has passed
export const POWERS = ['shield', 'slow', 'magnet'];
export const SLOW_TIME = 3, MAGNET_TIME = 5, SLOW_FACTOR = 0.45;
const MAGNET_REACH = 0.5; // rad: magnet pulls in dust on any ring this close in angle
export const FLARE_WARN = 1, FLARE_LIVE = 1.4, FLARE_WIDTH = 0.45; // s, s, rad

// speed: moon start speed, ramp: its gain per s, spawn: first/max gap between comets (s),
// spawnRamp: how fast that gap shrinks, minSpawn: its floor, comet: comet speed multiplier,
// flareAt: run time (s) when solar flares start.
export const LEVELS = {
  easy: { speed: 1.0, ramp: 0.02, spawn: 1.9, spawnRamp: 0.015, minSpawn: 0.8, comet: 0.8, flareAt: 45 },
  normal: { speed: 1.2, ramp: 0.03, spawn: 1.5, spawnRamp: 0.02, minSpawn: 0.5, comet: 1, flareAt: 30 },
  hard: { speed: 1.45, ramp: 0.04, spawn: 1.15, spawnRamp: 0.025, minSpawn: 0.38, comet: 1.25, flareAt: 20 },
};

export function createState(level = 'normal') {
  if (!LEVELS[level]) level = 'normal';
  const L = LEVELS[level];
  return {
    level, ring: 0, angle: 0, speed: L.speed, time: 0, score: 0, over: false,
    comets: [], dust: [], items: [], flares: [], spawnIn: L.spawn, flareIn: 0.5, // first flare 0.5 s after flareAt
    combo: 1, comboT: Infinity, dustTotal: 0, nearTotal: 0,
    shield: false, safeT: 0, slowT: 0, magnetT: 0,
  };
}

export function hop(s) { s.ring = (s.ring + 1) % RINGS; }
export function drop(s) { if (s.ring > 0) s.ring--; }

const gap = (a, b) => Math.abs(((a - b) % TAU + TAU + Math.PI) % TAU - Math.PI);
const wrap = (a) => ((a % TAU) + TAU) % TAU;
const hitAngle = (ring, r = HIT_R) => r / RADII[ring];

function timeToContact(s, c) {
  const v = c.dir * c.speed - s.speed; // relative to the player
  const g = wrap(c.angle - s.angle);
  return ((v < 0 ? g : TAU - g) - hitAngle(c.ring)) / Math.abs(v);
}

// Seconds until the nearest comet on the player's ring reaches them (Infinity if none).
export function threat(s) {
  return Math.min(Infinity, ...s.comets.filter((c) => c.ring === s.ring).map((c) => timeToContact(s, c)));
}

// Same seed, same random sequence: the daily run gives everyone the same comet pattern.
export function seeded(key) {
  let h = 2166136261;
  for (const ch of String(key)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { // mulberry32
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function spawn(s, rand) {
  const c = { ring: Math.floor(rand() * RINGS), angle: rand() * TAU, dir: rand() < 0.5 ? -1 : 1,
    speed: (0.5 + rand() * (0.6 + 0.02 * s.time)) * LEVELS[s.level].comet, life: 4 + rand() * 3, age: 0 };
  if (c.ring === s.ring && timeToContact(s, c) < MIN_TTC) {
    c.angle = wrap(s.angle + Math.PI);
    // Travel with the player at 80% of their speed: they close in slowly from behind.
    if (timeToContact(s, c) < MIN_TTC) { c.dir = 1; c.speed = s.speed * 0.8; }
  }
  s.comets.push(c);
  if (s.dust.length < 5 && rand() < 0.7) s.dust.push({ ring: Math.floor(rand() * RINGS), angle: rand() * TAU });
  // Power-ups are rare and one at a time, so the screen stays readable.
  if (!s.items.length && s.time > 8 && rand() < 0.12) {
    s.items.push({ kind: POWERS[Math.floor(rand() * POWERS.length)], ring: Math.floor(rand() * RINGS), angle: rand() * TAU, life: 6 });
  }
}

function spawnFlare(s, rand) {
  const f = { ring: Math.floor(rand() * RINGS), angle: rand() * TAU, warn: FLARE_WARN, live: FLARE_LIVE };
  // Never light up right where the player already is.
  if (f.ring === s.ring && gap(f.angle, s.angle) < FLARE_WIDTH + 0.5) f.angle = wrap(s.angle + Math.PI);
  s.flares.push(f);
}

export function step(s, dt, rand = Math.random) {
  const out = { hit: false, collected: 0, points: 0, near: 0, power: null, shieldUsed: false };
  if (s.over) return out;
  dt = Math.min(dt, 0.05); // app resumed after a pause: don't teleport
  const L = LEVELS[s.level];
  s.time += dt;
  s.speed = L.speed + L.ramp * s.time;
  s.angle = wrap(s.angle + s.speed * dt);
  s.comboT += dt;
  if (s.comboT > COMBO_WINDOW) s.combo = 1;
  s.slowT = Math.max(0, s.slowT - dt);
  s.magnetT = Math.max(0, s.magnetT - dt);
  s.safeT = Math.max(0, s.safeT - dt);

  s.spawnIn -= dt;
  if (s.spawnIn <= 0) {
    spawn(s, rand);
    s.spawnIn = Math.max(L.minSpawn, L.spawn - L.spawnRamp * s.time);
  }
  if (s.time >= L.flareAt) {
    s.flareIn -= dt;
    if (s.flareIn <= 0) { spawnFlare(s, rand); s.flareIn = 6 + rand() * 3; }
  }

  const cdt = s.slowT > 0 ? dt * SLOW_FACTOR : dt;
  for (const c of s.comets) {
    if (c.life !== undefined) c.life -= dt;
    if (c.age !== undefined) c.age += dt;
    c.angle = wrap(c.angle + c.dir * c.speed * cdt);
  }
  s.comets = s.comets.filter((c) => c.life === undefined || c.life > 0);
  for (const f of s.flares) { if (f.warn > 0) f.warn -= dt; else f.live -= dt; }
  s.flares = s.flares.filter((f) => f.live > 0);

  const hitting = s.comets.filter((c) => c.ring === s.ring && !(c.age < GRACE) && gap(c.angle, s.angle) < hitAngle(c.ring));
  const burned = s.flares.some((f) => f.warn <= 0 && f.ring === s.ring && gap(f.angle, s.angle) < FLARE_WIDTH / 2);
  if ((hitting.length || burned) && s.safeT <= 0) {
    if (s.shield) {
      s.shield = false; s.safeT = 1; out.shieldUsed = true;
      s.comets = s.comets.filter((c) => !hitting.includes(c));
    } else { s.over = true; out.hit = true; return out; }
  }

  // Near miss: a comet came close on the player's ring and is now past (or the player hopped away).
  for (const c of s.comets) {
    if (c.age < GRACE) continue;
    const close = c.ring === s.ring && gap(c.angle, s.angle) < hitAngle(c.ring) * NEAR;
    if (close) c.close = true;
    else if (c.close && !c.counted) { c.counted = true; out.near++; }
  }
  s.nearTotal += out.near;

  const caught = (d) => (s.magnetT > 0 && gap(d.angle, s.angle) < MAGNET_REACH)
    || (d.ring === s.ring && gap(d.angle, s.angle) < hitAngle(d.ring, DUST_R));
  const before = s.dust.length;
  s.dust = s.dust.filter((d) => !caught(d));
  out.collected = before - s.dust.length;
  for (let i = 0; i < out.collected; i++) {
    s.combo = s.comboT <= COMBO_WINDOW ? Math.min(COMBO_MAX, s.combo + 1) : 1;
    s.comboT = 0;
    out.points += s.combo;
  }
  s.dustTotal += out.collected;

  for (const it of s.items) it.life -= dt;
  const got = s.items.find((it) => it.ring === s.ring && gap(it.angle, s.angle) < hitAngle(it.ring, ITEM_R));
  if (got) {
    out.power = got.kind;
    if (got.kind === 'shield') s.shield = true;
    if (got.kind === 'slow') s.slowT = SLOW_TIME;
    if (got.kind === 'magnet') s.magnetT = MAGNET_TIME;
  }
  s.items = s.items.filter((it) => it !== got && it.life > 0);

  s.score += out.points + out.near;
  return out;
}
