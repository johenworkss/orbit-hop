# Orbit Hop — design (short)

**Intent:** a simple, original, offline game the user can install on Android and iOS home screens like a Vercel-hosted web app.

**Game:** a moon orbits a star on one of 3 rings. Tap = hop one ring out (from outermost: wraps to innermost). Swipe down = drop one ring in. Comets cross the rings; touching one ends the run. Stardust gives points. Speed ramps slowly. Runs last 30–90 s. Best score saved in localStorage. Dark sky, glow look. Vibration on hit (Android only; iOS web has none).

**Goals:** one-thumb play; works offline after first load; installable full-screen with its own icon.
**Non-goals:** accounts, leaderboards, sound, levels, app stores.
**Anti-goals:** needing a network connection to play; a build step or framework.

**Approaches considered:**
1. PWA, plain HTML/JS/canvas, manifest + service worker — **picked**: smallest, installs on both platforms, offline.
2. Native app (Capacitor/React Native) — rejected: needs app stores, user wants bookmark-to-home-screen.
3. Game framework (Phaser etc.) — rejected: too heavy for this.

**Constraints:** static files only, deployable to Vercel as-is (`npx vercel`). Deploy needs the user's Vercel account.

**Left to builder:** exact speeds, colours, comet spawn rules, icon art.
