// Renders build/icon.svg to PNGs and assembles icon.png, icon.ico (Windows) and icon.icns (macOS).
// Requires Playwright's Chromium (only needed when changing the icon).
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const svg = fs.readFileSync('build/icon.svg', 'utf8');
const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
const browser = await chromium.launch();
const page = await browser.newPage();
const png = {};
for (const s of sizes) {
  await page.setViewportSize({ width: s, height: s });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('width="1024" height="1024"', `width="${s}" height="${s}"`)}</body></html>`);
  png[s] = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } });
}
await browser.close();
fs.mkdirSync('build/icons', { recursive: true });
for (const s of sizes) fs.writeFileSync(`build/icons/${s}x${s}.png`, png[s]);
fs.writeFileSync('build/icon.png', png[1024]);

// ICO: PNG-compressed entries (supported since Windows Vista).
const icoSizes = [16, 24, 32, 48, 64, 128, 256];
const header = Buffer.alloc(6 + 16 * icoSizes.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(icoSizes.length, 4);
let offset = header.length;
icoSizes.forEach((s, i) => {
  const e = 6 + i * 16;
  header.writeUInt8(s >= 256 ? 0 : s, e); header.writeUInt8(s >= 256 ? 0 : s, e + 1);
  header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(png[s].length, e + 8); header.writeUInt32LE(offset, e + 12);
  offset += png[s].length;
});
fs.writeFileSync('build/icon.ico', Buffer.concat([header, ...icoSizes.map((s) => png[s])]));

// ICNS: PNG payloads keyed by OSType.
const types = [['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024], ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512]];
const chunks = types.map(([t, s]) => { const h = Buffer.alloc(8); h.write(t, 0, 'ascii'); h.writeUInt32BE(png[s].length + 8, 4); return Buffer.concat([h, png[s]]); });
const body = Buffer.concat(chunks);
const icnsHead = Buffer.alloc(8); icnsHead.write('icns', 0, 'ascii'); icnsHead.writeUInt32BE(body.length + 8, 4);
fs.writeFileSync('build/icon.icns', Buffer.concat([icnsHead, body]));
console.log('Icons written: build/icon.png, build/icon.ico, build/icon.icns');
