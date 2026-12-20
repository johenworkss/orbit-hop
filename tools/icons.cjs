// Renders icon.svg to the PNG icons: npm run icons
const { chromium } = require('playwright');
const sharp = require('sharp');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8');
(async () => {
  const b = await chromium.launch();
  for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    // Raw screenshots are ~5x larger than needed; quantize to a 256-colour palette.
    await sharp(await p.screenshot()).png({ palette: true, quality: 90, effort: 10, dither: 1 }).toFile(path.join(root, name));
    await p.close();
  }
  await b.close();
})();
