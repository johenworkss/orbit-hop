// Pure game rules for Orbit Hop: no DOM, so they run under node --test.
export const RINGS = 3;
const TAU = Math.PI * 2;
export const RADII = [0.18, 0.29, 0.4]; // ring radius as a share of the short screen side
const HIT_R = 0.04; // moon + comet drawn radius, same units: hits match what the player sees
const DUST_R = 0.05;
const GRACE = 0.4; // s: a new comet fades in and cannot hit yet
const MIN_TTC = 0.7; // s: a comet spawned on the player's ring is at least this far from contact

export function createState() {
  return { ring: 0, angle: 0, speed: 1.2, time: 0, score: 0, over: false, comets: [], dust: [], spawnIn: 1.5 };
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

function spawn(s, rand) {
  const c = { ring: Math.floor(rand() * RINGS), angle: rand() * TAU, dir: rand() < 0.5 ? -1 : 1,
    speed: 0.5 + rand() * (0.6 + 0.02 * s.time), life: 4 + rand() * 3, age: 0 };
  if (c.ring === s.ring && timeToContact(s, c) < MIN_TTC) {
    c.angle = wrap(s.angle + Math.PI);
    if (timeToContact(s, c) < MIN_TTC) c.dir = 1; // travel with the player: slow closing speed
  }
  s.comets.push(c);
  if (s.dust.length < 5 && rand() < 0.7) s.dust.push({ ring: Math.floor(rand() * RINGS), angle: rand() * TAU });
}

export function step(s, dt, rand = Math.random) {
  if (s.over) return { hit: false, collected: 0 };
  dt = Math.min(dt, 0.05); // app resumed after a pause: don't teleport
  s.time += dt;
  s.speed = 1.2 + 0.03 * s.time;
  s.angle = wrap(s.angle + s.speed * dt);

  s.spawnIn -= dt;
  if (s.spawnIn <= 0) {
    spawn(s, rand);
    s.spawnIn = Math.max(0.5, 1.5 - 0.02 * s.time);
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
