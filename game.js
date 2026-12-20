import { RINGS, RADII, LEVELS, createState, hop, drop, step, threat } from './logic.js';

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

// localStorage throws in some private modes: play on, just without saved progress.
const load = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, String(v)); } catch {} };
// Normal keeps the original key so existing best scores carry over.
const bestKey = (lv) => (lv === 'normal' ? 'orbithop.best' : `orbithop.best.${lv}`);
const HINT_KEY = 'orbithop.hinted';

let level = LEVELS[load('orbithop.level')] ? load('orbithop.level') : 'normal';
let best = Number(load(bestKey(level))) || 0;
let hinted = load(HINT_KEY) === '1';
let s = createState(level);
let playing = false, paused = false, endedAt = -Infinity, last = 0, shownR = 0, flash = 0, shake = 0, hintUntil = 0;
let W = 0, H = 0, S = 0;
const ringFlash = new Array(RINGS).fill(0);
let sparks = [];

// A few stars glint now and then (a brief four-point sparkle); the rest only twinkle softly.
const TINTS = ['255,255,255', '222,232,255', '255,241,214'];
const stars = Array.from({ length: 90 }, (_, i) => ({
  x: Math.random(), y: Math.random(), r: Math.random() * 1.3 + 0.3, p: Math.random() * 6,
  f: 0.6 + Math.random() * 1.4, tint: TINTS[i % 3], glint: i % 8 === 0, gf: 0.9 + Math.random() * 0.8,
}));

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  W = innerWidth; H = innerHeight; S = Math.min(W, H);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

const ringR = (i) => RADII[i] * S;
const pos = (ring, angle, r = ringR(ring)) => [W / 2 + Math.cos(angle) * r, H / 2 + Math.sin(angle) * r];

function hud() {
  $('score').textContent = s.score;
  $('best').textContent = `Best ${best}`;
}

function showMenu(on) {
  $('overlay').classList.toggle('hidden', !on);
  $('hud').classList.toggle('hidden', on);
}

function setLevel(lv) {
  level = lv; save('orbithop.level', lv);
  best = Number(load(bestKey(lv))) || 0;
  for (const b of document.querySelectorAll('#levels button')) b.setAttribute('aria-pressed', String(b.dataset.level === lv));
  if (!s.over) s = createState(lv);
  hud();
}

function start() {
  if (!paused) { s = createState(level); shownR = ringR(0); sparks = []; }
  playing = true; paused = false;
  $('levels').hidden = false;
  $('result').classList.remove('record');
  showMenu(false);
  hud();
}

function end() {
  playing = false; endedAt = performance.now(); flash = 1; shake = 1; hintUntil = 0;
  if (navigator.vibrate) navigator.vibrate(80);
  const record = s.score > best;
  if (record) { best = s.score; save(bestKey(level), best); }
  $('result').textContent = record ? `New best · ${s.score}` : `Score ${s.score} · Best ${best}`;
  $('result').classList.toggle('record', record);
  $('go').textContent = 'Tap to play';
  showMenu(true);
  hud();
}

// Ignore taps for a moment after a crash so a panic tap doesn't restart instantly.
const canStart = () => !playing && performance.now() - endedAt > 600;

function act(isDrop) {
  const from = s.ring;
  if (isDrop) {
    drop(s);
    if (!hinted) { hinted = true; save(HINT_KEY, 1); } // they found it on their own
  } else hop(s);
  if (s.ring !== from) ringFlash[s.ring] = 1;
}

let downY = null;
addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return; // let difficulty buttons take their own click
  downY = e.clientY; e.preventDefault();
}, { passive: false });
addEventListener('pointerup', (e) => {
  if (downY === null) return;
  const dy = e.clientY - downY; downY = null;
  if (!playing) { if (canStart()) start(); return; }
  act(dy > 40);
});
addEventListener('pointercancel', () => { downY = null; });
addEventListener('keydown', (e) => {
  if (e.repeat || e.target.closest?.('button')) return;
  if (!playing) { if ([' ', 'Enter', 'ArrowUp'].includes(e.key) && canStart()) start(); return; }
  if (e.key === ' ' || e.key === 'ArrowUp') act(false);
  else if (e.key === 'ArrowDown') act(true);
  else return;
  e.preventDefault();
});
addEventListener('contextmenu', (e) => e.preventDefault());
// iOS pinch: block it mid-run only, so the menu text can still be zoomed.
document.addEventListener('gesturestart', (e) => { if (playing) e.preventDefault(); });

for (const b of document.querySelectorAll('#levels button')) b.addEventListener('click', () => setLevel(b.dataset.level));

function glow(x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function drawStars(t) {
  const still = calm.matches;
  for (const st of stars) {
    const x = st.x * W, y = st.y * H;
    const a = still ? 0.55 : 0.4 + 0.3 * Math.sin(t / 1000 * st.f + st.p);
    ctx.fillStyle = `rgba(${st.tint},${a})`;
    ctx.beginPath(); ctx.arc(x, y, st.r, 0, Math.PI * 2); ctx.fill();
    if (still || !st.glint) continue;
    // Sharp, rare peak: sin^30 is near zero most of the cycle, so each star glints for ~0.3 s every few seconds.
    const k = Math.pow(Math.max(0, Math.sin(t / 1000 * st.gf + st.p)), 30);
    if (k < 0.03) continue;
    const len = (3 + st.r * 5) * k;
    ctx.strokeStyle = `rgba(${st.tint},${0.85 * k})`; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(x - len, y); ctx.lineTo(x + len, y); ctx.moveTo(x, y - len); ctx.lineTo(x, y + len); ctx.stroke();
    glow(x, y, st.r * 4 * k + 1, `rgba(${st.tint},${0.4 * k})`);
  }
}

function draw(t) {
  ctx.save();
  if (shake > 0 && !calm.matches) ctx.translate((Math.random() - 0.5) * S * 0.024 * shake, (Math.random() - 0.5) * S * 0.024 * shake);

  const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
  bg.addColorStop(0, '#141a3a'); bg.addColorStop(1, '#070b1a');
  ctx.fillStyle = bg; ctx.fillRect(-W, -H, W * 3, H * 3);

  drawStars(t);

  const pulse = calm.matches ? 1 : 1 + 0.06 * Math.sin(t / 400);
  glow(W / 2, H / 2, S * 0.14 * pulse, 'rgba(255,190,90,0.55)');
  glow(W / 2, H / 2, S * 0.055, 'rgba(255,240,200,1)');

  for (let i = 0; i < RINGS; i++) {
    const base = playing && i === s.ring ? 0.45 : 0.15;
    ctx.lineWidth = 1.5 + ringFlash[i] * 1.5;
    ctx.strokeStyle = `rgba(150,180,255,${base + ringFlash[i] * 0.4})`;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, ringR(i), 0, Math.PI * 2); ctx.stroke();
  }

  for (const d of s.dust) {
    const [x, y] = pos(d.ring, d.angle);
    const k = S * 0.014 * (calm.matches ? 1 : 1 + 0.25 * Math.sin(t / 150 + d.angle * 5));
    glow(x, y, k * 3, 'rgba(255,220,130,0.5)');
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.moveTo(x, y - k); ctx.lineTo(x + k, y); ctx.lineTo(x, y + k); ctx.lineTo(x - k, y); ctx.fill();
  }

  for (const c of s.comets) {
    const r = ringR(c.ring);
    const fade = Math.max(0, Math.min(1, c.life ?? 1, (c.age ?? 1) / 0.4));
    ctx.globalAlpha = fade;
    for (let i = 8; i >= 1; i--) {
      const [x, y] = pos(c.ring, c.angle - c.dir * i * 0.045, r);
      ctx.fillStyle = `rgba(120,200,255,${0.5 * (1 - i / 9)})`;
      ctx.beginPath(); ctx.arc(x, y, S * 0.016 * (1 - i / 11), 0, Math.PI * 2); ctx.fill();
    }
    const [x, y] = pos(c.ring, c.angle, r);
    glow(x, y, S * 0.05, 'rgba(120,200,255,0.5)');
    ctx.fillStyle = '#dff4ff'; ctx.beginPath(); ctx.arc(x, y, S * 0.018, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  for (const p of sparks) {
    ctx.fillStyle = `rgba(255,233,168,${p.life})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, S * 0.006 * (0.5 + p.life), 0, Math.PI * 2); ctx.fill();
  }

  // Ease the moon between rings so a hop reads as motion.
  shownR += (ringR(s.ring) - shownR) * 0.3;
  const idle = !playing && !paused && !s.over && s.time === 0;
  // On the first menu, the moon circles slowly behind the title to show what the game is.
  const angle = idle ? (calm.matches ? -Math.PI / 4 : t / 1000 * 0.5) : s.angle;
  const [x, y] = pos(s.ring, angle, idle ? ringR(1) : shownR);
  glow(x, y, S * 0.06, 'rgba(255,255,255,0.35)');
  ctx.fillStyle = s.over ? '#ff8f8f' : '#ffffff';
  ctx.beginPath(); ctx.arc(x, y, S * 0.022, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,80,80,${flash * 0.35})`; ctx.fillRect(0, 0, W, H);
    flash = Math.max(0, flash - 0.04);
  }
}

function burst() {
  const [x, y] = pos(s.ring, s.angle, shownR);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4, v = S * (0.15 + Math.random() * 0.2);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
  }
}

function effects(dt) {
  for (let i = 0; i < RINGS; i++) ringFlash[i] = Math.max(0, ringFlash[i] - dt * 4);
  shake = Math.max(0, shake - dt * 3);
  for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 2.2; }
  sparks = sparks.filter((p) => p.life > 0);
}

// First-run tip: the first time dropping a ring would dodge an incoming comet, say so.
function maybeHint(now) {
  if (hinted || s.ring === 0 || threat(s) > 1) return;
  if (threat({ ...s, ring: s.ring - 1 }) < 1.5) return;
  hinted = true; save(HINT_KEY, 1);
  hintUntil = now + 2500;
}

function frame(t) {
  const dt = last ? (t - last) / 1000 : 0;
  last = t;
  if (playing) {
    const { hit, collected } = step(s, dt);
    if (collected) { hud(); burst(); }
    if (hit) end();
    else maybeHint(t);
  }
  effects(Math.min(dt, 0.05));
  $('hint').classList.toggle('shown', playing && t < hintUntil);
  draw(t);
  requestAnimationFrame(frame);
}

// Leaving the app (notification, app switch) pauses the run instead of playing on blind.
document.addEventListener('visibilitychange', () => {
  last = 0;
  if (!document.hidden || !playing) return;
  playing = false; paused = true; endedAt = performance.now();
  $('result').textContent = `Paused · Score ${s.score}`;
  $('result').classList.remove('record');
  $('go').textContent = 'Tap to resume';
  $('levels').hidden = true; // switching level mid-run would throw the run away
  showMenu(true);
});

$('hint').textContent = finePointer ? 'Press ↓ to drop in' : 'Swipe down to drop in';
if (finePointer) $('keys').hidden = false;
setLevel(level);
showMenu(true);
requestAnimationFrame(frame);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
