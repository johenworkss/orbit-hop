// Pure game rules for Orbit Hop: no DOM, so they run under node --test.
export const RINGS = 3;
const TAU = Math.PI * 2;
const HIT = 0.18; // rad: collision / pickup distance
const SAFE = 0.8; // rad: never spawn a comet this close to the player on its ring

export function createState() {
  return { ring: 0, angle: 0, speed: 1.2, time: 0, score: 0, over: false, comets: [], dust: [], spawnIn: 1.5 };
}

export function hop(s) { s.ring = (s.ring + 1) % RINGS; }
export function drop(s) { if (s.ring > 0) s.ring--; }

const gap = (a, b) => Math.abs(((a - b) % TAU + TAU + Math.PI) % TAU - Math.PI);
const wrap = (a) => ((a % TAU) + TAU) % TAU;

function spawn(s, rand) {
  const ring = Math.floor(rand() * RINGS);
  let angle = rand() * TAU;
  if (ring === s.ring && gap(angle, s.angle) < SAFE) angle = wrap(s.angle + Math.PI);
  s.comets.push({ ring, angle, dir: rand() < 0.5 ? -1 : 1, speed: 0.5 + rand() * (0.6 + 0.02 * s.time), life: 4 + rand() * 3 });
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
    c.angle = wrap(c.angle + c.dir * c.speed * dt);
  }
  s.comets = s.comets.filter((c) => c.life === undefined || c.life > 0);

  const hit = s.comets.some((c) => c.ring === s.ring && gap(c.angle, s.angle) < HIT);
  if (hit) s.over = true;

  const before = s.dust.length;
  s.dust = s.dust.filter((d) => !(d.ring === s.ring && gap(d.angle, s.angle) < HIT));
  const collected = before - s.dust.length;
  s.score += collected;
  return { hit, collected };
}
