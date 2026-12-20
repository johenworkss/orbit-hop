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
