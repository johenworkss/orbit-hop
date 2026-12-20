import { RINGS, RADII, COMBO_WINDOW, FLARE_WIDTH, createState, hop, drop, step, threat, seeded } from './logic.js';
import { sfx, music, setMuted } from './audio.js';

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

// localStorage throws in some private modes: play on, just without saved progress.
const load = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, String(v)); } catch {} };
const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time
const MODES = ['easy', 'normal', 'hard', 'daily'];
const NAMES = { easy: 'Easy', normal: 'Normal', hard: 'Hard', daily: 'Daily' };
// Normal keeps the original key so existing best scores carry over. Each day's daily run has its own best.
const bestKey = (m) => (m === 'normal' ? 'orbithop.best' : m === 'daily' ? `orbithop.best.daily.${today()}` : `orbithop.best.${m}`);
const HINT_KEY = 'orbithop.hinted', STATS_KEY = 'orbithop.stats';

// Moons unlock by stardust collected across all runs.
const SKINS = [
  { id: 'moon', name: 'Moon', need: 0, color: '#ffffff', glow: '255,255,255' },
  { id: 'ember', name: 'Ember', need: 50, color: '#ffb36b', glow: '255,160,90' },
  { id: 'frost', name: 'Frost', need: 150, color: '#9fe3ff', glow: '140,215,255' },
  { id: 'comet', name: 'Comet', need: 400, color: '#ffe9a8', glow: '255,220,130', trail: true },
];
const POWER_LOOK = {
  shield: { name: 'Shield', color: '#7fffd4', glow: '127,255,212' },
  slow: { name: 'Slow-mo', color: '#c49bff', glow: '196,155,255' },
  magnet: { name: 'Magnet', color: '#ff9f9f', glow: '255,140,140' },
};

const loadStats = () => {
  try { return { runs: 0, dust: 0, longest: 0, skin: 'moon', ...JSON.parse(load(STATS_KEY) || '{}') }; }
  catch { return { runs: 0, dust: 0, longest: 0, skin: 'moon' }; }
};
let stats = loadStats();
const skin = () => SKINS.find((k) => k.id === stats.skin && k.need <= stats.dust) || SKINS[0];

let mode = MODES.includes(load('orbithop.level')) ? load('orbithop.level') : 'normal';
let best = Number(load(bestKey(mode))) || 0;
let hinted = load(HINT_KEY) === '1';
let muted = load('orbithop.muted') === '1';
setMuted(muted);
let s = createState(mode === 'daily' ? 'normal' : mode);
let rand = Math.random;
let playing = false, paused = false, endedAt = -Infinity, last = 0, shownR = 0, flash = 0, shake = 0, hintUntil = 0;
let W = 0, H = 0, S = 0;
const ringFlash = new Array(RINGS).fill(0);
let sparks = [], pops = [], trail = [];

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
const moonPos = () => pos(s.ring, s.angle, shownR);

function hud() {
  $('score').textContent = s.score;
  $('combo').textContent = s.combo > 1 && s.comboT <= COMBO_WINDOW ? `×${s.combo}` : '';
  const p = [];
  if (s.shield) p.push('Shield');
  if (s.slowT > 0) p.push(`Slow ${Math.ceil(s.slowT)}`);
  if (s.magnetT > 0) p.push(`Magnet ${Math.ceil(s.magnetT)}`);
  $('power').textContent = p.join(' · ');
  $('best').textContent = `Best ${best}`;
}

function showMenu(on) {
  $('overlay').classList.toggle('hidden', !on);
  $('hud').classList.toggle('hidden', on);
}

function setMode(m) {
  mode = m; save('orbithop.level', m);
  best = Number(load(bestKey(m))) || 0;
  for (const b of document.querySelectorAll('#levels button')) b.setAttribute('aria-pressed', String(b.dataset.level === m));
  $('daily-note').hidden = m !== 'daily';
  if (!s.over) s = createState(m === 'daily' ? 'normal' : m);
  hud();
}

function start() {
  if (!paused) {
    s = createState(mode === 'daily' ? 'normal' : mode);
    rand = mode === 'daily' ? seeded(today()) : Math.random;
    shownR = ringR(0); sparks = []; pops = []; trail = [];
  }
  playing = true; paused = false;
  $('levels').hidden = false;
  $('result').classList.remove('record');
  $('share').hidden = true; $('unlock').textContent = '';
  showMenu(false);
  music(true);
  hud();
}

function end() {
  playing = false; endedAt = performance.now(); flash = 1; shake = 1; hintUntil = 0;
  music(false); sfx.crash();
  if (navigator.vibrate) navigator.vibrate(80);
  const record = s.score > best;
  if (record) { best = s.score; save(bestKey(mode), best); }
  const before = stats.dust;
  stats.runs++; stats.dust += s.dustTotal; stats.longest = Math.max(stats.longest, s.time);
  save(STATS_KEY, JSON.stringify(stats));
  const fresh = SKINS.filter((k) => k.need > before && k.need <= stats.dust);
  $('unlock').textContent = fresh.length ? `Unlocked: ${fresh.map((k) => k.name).join(', ')} moon. Pick it in Stats.` : '';
  $('result').textContent = record ? `New best · ${s.score}` : `Score ${s.score} · Best ${best}`;
  $('result').classList.toggle('record', record);
  $('share').hidden = false; $('share').textContent = 'Share score';
  $('go').textContent = 'Tap to play';
  showMenu(true);
  hud();
}

// Ignore taps for a moment after a crash so a panic tap doesn't restart instantly.
const canStart = () => !playing && performance.now() - endedAt > 600;
const statsOpen = () => !$('stats').hidden;

function act(isDrop) {
  const from = s.ring;
  if (isDrop) {
    drop(s);
    if (!hinted) { hinted = true; save(HINT_KEY, 1); } // they found it on their own
  } else hop(s);
  if (s.ring !== from) { ringFlash[s.ring] = 1; (isDrop ? sfx.drop : sfx.hop)(); }
}

let downY = null;
addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, #stats')) return; // buttons and the stats panel handle their own taps
  downY = e.clientY; e.preventDefault();
}, { passive: false });
addEventListener('pointerup', (e) => {
  if (downY === null) return;
  const dy = e.clientY - downY; downY = null;
  if (statsOpen()) return;
  if (!playing) { if (canStart()) start(); return; }
  act(dy > 40);
});
addEventListener('pointercancel', () => { downY = null; });
addEventListener('keydown', (e) => {
  if (statsOpen()) { if (e.key === 'Escape') closeStats(); return; }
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

for (const b of document.querySelectorAll('#levels button')) b.addEventListener('click', () => setMode(b.dataset.level));

function syncMute() {
  $('mute').textContent = muted ? 'Sound off' : 'Sound on';
  $('mute').setAttribute('aria-pressed', String(!muted));
}
$('mute').addEventListener('click', () => { muted = !muted; save('orbithop.muted', muted ? 1 : 0); setMuted(muted); syncMute(); });

$('share').addEventListener('click', async () => {
  const label = mode === 'daily' ? `the ${today()} daily run` : `${NAMES[mode]}`;
  const text = `I scored ${s.score} on Orbit Hop (${label}).`;
  const url = location.origin + location.pathname;
  try {
    if (navigator.share) await navigator.share({ title: 'Orbit Hop', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); $('share').textContent = 'Copied'; }
  } catch {} // the user closed the share sheet, or the clipboard is blocked
});

function renderStats() {
  const levelBest = (m) => Number(load(bestKey(m))) || 0;
  const rows = [
    ['Runs', stats.runs], ['Stardust collected', stats.dust], ['Longest run', `${Math.floor(stats.longest)} s`],
    ['Best on Easy', levelBest('easy')], ['Best on Normal', levelBest('normal')], ['Best on Hard', levelBest('hard')],
    ["Today's daily best", levelBest('daily')],
  ];
  $('stat-list').replaceChildren(...rows.flatMap(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v; return [dt, dd];
  }));
  $('skins').replaceChildren(...SKINS.map((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    const open = k.need <= stats.dust;
    b.disabled = !open;
    b.setAttribute('aria-pressed', String(skin().id === k.id));
    b.innerHTML = `<span class="swatch" style="background:${k.color}"></span>`;
    b.append(open ? k.name : `${k.name} · ${k.need} stardust`);
    b.addEventListener('click', () => { stats.skin = k.id; save(STATS_KEY, JSON.stringify(stats)); renderStats(); });
    return b;
  }));
}
function openStats() { renderStats(); $('stats').hidden = false; $('close-stats').focus(); }
function closeStats() { $('stats').hidden = true; $('stats-btn').focus(); }
$('stats-btn').addEventListener('click', openStats);
$('close-stats').addEventListener('click', closeStats);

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

function drawFlares(t) {
  for (const f of s.flares) {
    const r = ringR(f.ring), a0 = f.angle - FLARE_WIDTH / 2, a1 = f.angle + FLARE_WIDTH / 2;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, r, a0, a1);
    if (f.warn > 0) {
      const blink = calm.matches ? 0.6 : 0.35 + 0.35 * Math.sin(t / 60);
      ctx.setLineDash([6, 6]); ctx.lineWidth = 3; ctx.strokeStyle = `rgba(255,140,60,${blink})`; ctx.stroke(); ctx.setLineDash([]);
    } else {
      const fade = Math.min(1, f.live / 0.3);
      ctx.lineCap = 'round';
      ctx.lineWidth = S * 0.05; ctx.strokeStyle = `rgba(255,110,50,${0.25 * fade})`; ctx.stroke();
      ctx.lineWidth = S * 0.018; ctx.strokeStyle = `rgba(255,170,90,${fade})`; ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }
}

function drawItems(t) {
  for (const it of s.items) {
    if (it.life < 1.5 && !calm.matches && Math.sin(t / 70) < 0) continue; // blink before it vanishes
    const [x, y] = pos(it.ring, it.angle), k = S * 0.02, look = POWER_LOOK[it.kind];
    glow(x, y, k * 3, `rgba(${look.glow},0.45)`);
    ctx.strokeStyle = look.color; ctx.fillStyle = look.color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, k, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    if (it.kind === 'shield') { ctx.arc(x, y, k * 0.45, 0, Math.PI * 2); ctx.fill(); }
    if (it.kind === 'slow') { ctx.moveTo(x, y); ctx.lineTo(x, y - k * 0.65); ctx.moveTo(x, y); ctx.lineTo(x + k * 0.5, y); ctx.stroke(); }
    if (it.kind === 'magnet') { // horseshoe: a U with straight arms
      const m = k * 0.42;
      ctx.moveTo(x - m, y - m); ctx.lineTo(x - m, y); ctx.arc(x, y, m, Math.PI, 0, true); ctx.lineTo(x + m, y - m); ctx.stroke();
    }
  }
}

function draw(t) {
  ctx.save();
  if (shake > 0 && !calm.matches) ctx.translate((Math.random() - 0.5) * S * 0.024 * shake, (Math.random() - 0.5) * S * 0.024 * shake);

  const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
  bg.addColorStop(0, s.slowT > 0 ? '#1d1a44' : '#141a3a'); bg.addColorStop(1, '#070b1a');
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

  drawFlares(t);

  for (const d of s.dust) {
    const [x, y] = pos(d.ring, d.angle);
    const k = S * 0.014 * (calm.matches ? 1 : 1 + 0.25 * Math.sin(t / 150 + d.angle * 5));
    glow(x, y, k * 3, 'rgba(255,220,130,0.5)');
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.moveTo(x, y - k); ctx.lineTo(x + k, y); ctx.lineTo(x, y + k); ctx.lineTo(x - k, y); ctx.fill();
  }

  drawItems(t);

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
  const look = skin();
  if (look.trail && playing) {
    trail.push([x, y]); if (trail.length > 14) trail.shift();
    trail.forEach(([tx, ty], i) => {
      ctx.fillStyle = `rgba(${look.glow},${0.35 * (i / trail.length)})`;
      ctx.beginPath(); ctx.arc(tx, ty, S * 0.018 * (i / trail.length), 0, Math.PI * 2); ctx.fill();
    });
  }
  if (s.magnetT > 0) { ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,140,140,0.25)'; ctx.beginPath(); ctx.arc(x, y, S * 0.09, 0, Math.PI * 2); ctx.stroke(); }
  const blinkOut = s.safeT > 0 && !calm.matches && Math.sin(t / 50) < 0;
  if (!blinkOut) {
    glow(x, y, S * 0.06, `rgba(${look.glow},0.35)`);
    ctx.fillStyle = s.over ? '#ff8f8f' : look.color;
    ctx.beginPath(); ctx.arc(x, y, S * 0.022, 0, Math.PI * 2); ctx.fill();
  }
  if (s.shield) { ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(127,255,212,0.8)'; ctx.beginPath(); ctx.arc(x, y, S * 0.038, 0, Math.PI * 2); ctx.stroke(); }

  ctx.textAlign = 'center'; ctx.font = `600 ${Math.round(S * 0.04)}px system-ui, sans-serif`;
  for (const p of pops) { ctx.fillStyle = `rgba(${p.color},${Math.min(1, p.life * 2)})`; ctx.fillText(p.text, p.x, p.y); }

  ctx.restore();
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,80,80,${flash * 0.35})`; ctx.fillRect(0, 0, W, H);
    flash = Math.max(0, flash - 0.04);
  }
}

function burst() {
  const [x, y] = moonPos();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4, v = S * (0.15 + Math.random() * 0.2);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
  }
}

function pop(text, color = '255,233,168') {
  const [x, y] = moonPos();
  pops.push({ text, color, x, y: y - S * 0.05, life: 1 });
}

function effects(dt) {
  for (let i = 0; i < RINGS; i++) ringFlash[i] = Math.max(0, ringFlash[i] - dt * 4);
  shake = Math.max(0, shake - dt * 3);
  for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 2.2; }
  sparks = sparks.filter((p) => p.life > 0);
  for (const p of pops) { if (!calm.matches) p.y -= S * 0.08 * dt; p.life -= dt * 1.2; }
  pops = pops.filter((p) => p.life > 0);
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
    const r = step(s, dt, rand);
    if (r.hit) end();
    else {
      if (r.collected) { burst(); sfx.pickup(s.combo); pop(s.combo > 1 ? `+${r.points} ×${s.combo}` : `+${r.points}`); }
      if (r.near) { sfx.near(); pop('Close! +1', '150,200,255'); }
      if (r.power) { sfx.power(); pop(POWER_LOOK[r.power].name, POWER_LOOK[r.power].glow); }
      if (r.shieldUsed) { sfx.shield(); shake = 0.5; }
      maybeHint(t);
    }
    hud();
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
  music(false);
  $('result').textContent = `Paused · Score ${s.score}`;
  $('result').classList.remove('record');
  $('go').textContent = 'Tap to resume';
  $('levels').hidden = true; // switching level mid-run would throw the run away
  showMenu(true);
});

$('hint').textContent = finePointer ? 'Press ↓ to drop in' : 'Swipe down to drop in';
if (finePointer) $('keys').hidden = false;
syncMute();
setMode(mode);
showMenu(true);
requestAnimationFrame(frame);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
