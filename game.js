import { RINGS, RADII, createState, hop, drop, step } from './logic.js';

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const $ = (id) => document.getElementById(id);
const BEST_KEY = 'orbithop.best';

// localStorage throws in some private modes: play on, just without a saved best.
const loadBest = () => { try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; } };
const saveBest = (v) => { try { localStorage.setItem(BEST_KEY, String(v)); } catch {} };

let best = loadBest();
let s = createState();
let playing = false, paused = false, endedAt = -Infinity, last = 0, shownR = 0, flash = 0;
let W = 0, H = 0, S = 0;

const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.3 + 0.3, p: Math.random() * 6 }));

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

function start() {
  if (!paused) { s = createState(); shownR = ringR(0); }
  playing = true; paused = false;
  $('overlay').classList.add('hidden');
  hud();
}

function end() {
  playing = false; endedAt = performance.now(); flash = 1;
  if (navigator.vibrate) navigator.vibrate(80);
  if (s.score > best) { best = s.score; saveBest(best); }
  $('result').textContent = `Score ${s.score} · Best ${best}`;
  $('go').textContent = 'Tap to play';
  $('overlay').classList.remove('hidden');
  hud();
}

// Ignore taps for a moment after a crash so a panic tap doesn't restart instantly.
const canStart = () => !playing && performance.now() - endedAt > 600;

let downY = null;
addEventListener('pointerdown', (e) => { downY = e.clientY; e.preventDefault(); }, { passive: false });
addEventListener('pointerup', (e) => {
  if (downY === null) return;
  const dy = e.clientY - downY; downY = null;
  if (!playing) { if (canStart()) start(); return; }
  if (dy > 40) drop(s); else hop(s);
});
addEventListener('pointercancel', () => { downY = null; });
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (!playing) { if ([' ', 'Enter', 'ArrowUp'].includes(e.key) && canStart()) start(); return; }
  if (e.key === ' ' || e.key === 'ArrowUp') hop(s);
  else if (e.key === 'ArrowDown') drop(s);
  else return;
  e.preventDefault();
});
addEventListener('contextmenu', (e) => e.preventDefault());
// iOS pinch: block it mid-run only, so the menu text can still be zoomed.
document.addEventListener('gesturestart', (e) => { if (playing) e.preventDefault(); });

function glow(x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function draw(t) {
  const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
  bg.addColorStop(0, '#141a3a'); bg.addColorStop(1, '#070b1a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  for (const st of stars) {
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t / 900 + st.p);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  const pulse = 1 + 0.06 * Math.sin(t / 400);
  glow(W / 2, H / 2, S * 0.14 * pulse, 'rgba(255,190,90,0.55)');
  glow(W / 2, H / 2, S * 0.055, 'rgba(255,240,200,1)');

  ctx.lineWidth = 1.5;
  for (let i = 0; i < RINGS; i++) {
    ctx.strokeStyle = playing && i === s.ring ? 'rgba(150,180,255,0.45)' : 'rgba(150,180,255,0.15)';
    ctx.beginPath(); ctx.arc(W / 2, H / 2, ringR(i), 0, Math.PI * 2); ctx.stroke();
  }

  for (const d of s.dust) {
    const [x, y] = pos(d.ring, d.angle);
    const k = S * 0.014 * (1 + 0.25 * Math.sin(t / 150 + d.angle * 5));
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

  // Ease the moon between rings so a hop reads as motion.
  shownR += (ringR(s.ring) - shownR) * 0.3;
  if (playing || paused || s.over) {
    const [x, y] = pos(s.ring, s.angle, shownR);
    glow(x, y, S * 0.06, 'rgba(255,255,255,0.35)');
    ctx.fillStyle = s.over ? '#ff8f8f' : '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, S * 0.022, 0, Math.PI * 2); ctx.fill();
  }

  if (flash > 0) {
    ctx.fillStyle = `rgba(255,80,80,${flash * 0.35})`; ctx.fillRect(0, 0, W, H);
    flash = Math.max(0, flash - 0.04);
  }
}

function frame(t) {
  const dt = last ? (t - last) / 1000 : 0;
  last = t;
  if (playing) {
    const { hit, collected } = step(s, dt);
    if (collected) hud();
    if (hit) end();
  }
  draw(t);
  requestAnimationFrame(frame);
}

// Leaving the app (notification, app switch) pauses the run instead of playing on blind.
document.addEventListener('visibilitychange', () => {
  last = 0;
  if (!document.hidden || !playing) return;
  playing = false; paused = true; endedAt = performance.now();
  $('result').textContent = `Paused · Score ${s.score}`;
  $('go').textContent = 'Tap to resume';
  $('overlay').classList.remove('hidden');
});
hud();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
