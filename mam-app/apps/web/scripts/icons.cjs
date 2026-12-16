// Xuất icon PNG cho PWA từ logo SVG (dùng Chromium có sẵn của Playwright)
const { chromium } = require('playwright');
const path = require('path');
const leaf = (bg, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">
  <rect width="64" height="64" fill="${bg}"/>
  <g transform="translate(32 32) scale(${pad}) translate(-32 -32)">
    <path d="M32 50V30" stroke="#FBF7EF" stroke-width="4" stroke-linecap="round"/>
    <path d="M32 32c0-9-7-15-17-15 0 10 7 16 17 15z" fill="#FBF7EF"/>
    <path d="M32 28c0-8 6-13 15-13 0 9-6 14-15 13z" fill="#CFE3C9"/>
  </g></svg>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const out = [
    ['icon-192.png', 192, leaf('#4E8B57', 1.05)],
    ['icon-512.png', 512, leaf('#4E8B57', 1.05)],
    ['icon-maskable-512.png', 512, leaf('#4E8B57', 0.8)],
    ['apple-touch-icon.png', 180, leaf('#4E8B57', 1.0)],
  ];
  for (const [name, size, svg] of out) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    await p.screenshot({ path: path.join(__dirname, '..', 'public', name), omitBackground: false });
  }
  await b.close();
  console.log('Đã tạo icon');
})();
