# Orbit Hop

A one-thumb arcade game. Tap to hop out a ring, swipe down to drop in, dodge comets, grab stardust.
Installable on Android and iOS home screens; plays offline after the first visit.

- Easy, Normal and Hard, plus a Daily run with the same comet pattern for everyone that day
- Quick pickups build a combo (up to ×5); a comet that passes close scores a near-miss point
- Rare power-ups: shield (absorbs one hit), slow-mo, magnet
- Solar flares from 30 s on Normal (45 s Easy, 20 s Hard): a dashed arc warns, then it burns
- Moons unlock as you collect stardust; stats, sound toggle and score sharing on the menu

## Run locally

```bash
python3 -m http.server 8000
```

Open http://localhost:8000.

## Test

```bash
npm test
```

```bash
npm install
npm run e2e
```

`npm install` fetches Playwright for the browser check (run `npx playwright install chromium` once if it asks for a browser). `npm run icons` rebuilds the PNG icons from `icon.svg`.

## Deploy (Vercel)

Import this repo in Vercel, or run `npx vercel --prod` from this folder. There is no build step.
Installed copies pick up a new deploy the next time they open online.

## Install on a phone

- iPhone: open the site in Safari, tap Share, then "Add to Home Screen".
- Android: open it in Chrome, then tap "Install app" (or menu, then "Add to Home screen").
