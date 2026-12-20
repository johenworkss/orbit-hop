// Pure game rules for Orbit Hop: no DOM, so they run under node --test.
export const RINGS = 3;
const TAU = Math.PI * 2;
export const RADII = [0.18, 0.29, 0.4]; // ring radius as a share of the short screen side
const HIT_R = 0.04; // moon + comet drawn radius, same units: hits match what the player sees
const DUST_R = 0.05;
const GRACE = 0.4; // s: a new comet fades in and cannot hit yet
const MIN_TTC = 0.7; // s: a comet spawned on the player's ring is at least this far from contact

// speed: moon start speed, ramp: its gain per s, spawn: first/max gap between comets (s),
// spawnRamp: how fast that gap shrinks, minSpawn: its floor, comet: comet speed multiplier.
export const LEVELS = {
  easy: { speed: 1.0, ramp: 0.02, spawn: 1.9, spawnRamp: 0.015, minSpawn: 0.8, comet: 0.8 },
  normal: { speed: 1.2, ramp: 0.03, spawn: 1.5, spawnRamp: 0.02, minSpawn: 0.5, comet: 1 },
  hard: { speed: 1.45, ramp: 0.04, spawn: 1.15, spawnRamp: 0.025, minSpawn: 0.38, comet: 1.25 },
};

export function createState(level = 'normal') {
  if (!LEVELS[level]) level = 'normal';
  const L = LEVELS[level];
  return { level, ring: 0, angle: 0, speed: L.speed, time: 0, score: 0, over: false, comets: [], dust: [], spawnIn: L.spawn };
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
}

export function step(s, dt, rand = Math.random) {
  if (s.over) return { hit: false, collected: 0 };
  dt = Math.min(dt, 0.05); // app resumed after a pause: don't teleport
  const L = LEVELS[s.level];
  s.time += dt;
  s.speed = L.speed + L.ramp * s.time;
  s.angle = wrap(s.angle + s.speed * dt);

  s.spawnIn -= dt;
  if (s.spawnIn <= 0) {
    spawn(s, rand);
    s.spawnIn = Math.max(L.minSpawn, L.spawn - L.spawnRamp * s.time);
  }

  for (const c of s.comets) {
    if (c.life !== undefined) c.life -= dt;
    if (c.age !== undefined) c.age += dt;
    c.angle = wrap(c.angle + c.dir * c.speed * dt);
  }
  s.comets = s.comets.filter((c) => c.life === undefined || c.life > 0);

  const hit = s.comets.some((c) => c.ring === s.ring && !(c.age < GRACE) && gap(c.angle, s.angle) < hitAngle(c.ring));
  if (hit) s.over = true;

  const before = s.dust.length;
  s.dust = s.dust.filter((d) => !(d.ring === s.ring && gap(d.angle, s.angle) < hitAngle(d.ring, DUST_R)));
  const collected = before - s.dust.length;
  s.score += collected;
  return { hit, collected };
}
