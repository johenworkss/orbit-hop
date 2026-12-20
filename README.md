# Orbit Hop

A one-thumb arcade game. Tap to hop out a ring, swipe down to drop in, dodge comets, grab stardust.
Installable on Android and iOS home screens; plays offline after the first visit.

## Run locally

```bash
python3 -m http.server 8000
```

Open http://localhost:8000.

## Test

```bash
node --test
```

```bash
node e2e/check.cjs
```

The second command needs Playwright with Chromium.

## Deploy (Vercel)

Import this repo in Vercel, or run `npx vercel --prod` from this folder. There is no build step.

**On each release, bump `CACHE` in `sw.js`** (for example `orbithop-v2`), or installed copies keep the old version.

## Install on a phone

- iPhone: open the site in Safari, tap Share, then "Add to Home Screen".
- Android: open it in Chrome, then tap "Install app" (or menu, then "Add to Home screen").
