// Render app/icon.svg to PNG icons with Playwright's Chromium.
const { chromium } = require('@playwright/test');
const fs = require('fs'), path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '../app/icon.svg'), 'utf8'), b = await chromium.launch(), p = await b.newPage();
  for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable.png', 512, 1]]) {
    await p.setViewportSize({ width: size, height: size });
    const inner = pad ? svg.replace('rx="112"', 'rx="0"').replace('translate(96 96) scale(5)', 'translate(128 128) scale(4)') : svg;
    await p.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${size}px;height:${size}px;display:block}</style>${inner}`);
    await p.screenshot({ path: path.join(__dirname, '../app', name), omitBackground: true });
  }
  await b.close(); console.log('icons ok');
})();
