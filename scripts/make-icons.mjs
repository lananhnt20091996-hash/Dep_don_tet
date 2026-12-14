// Tạo icon PNG cho PWA từ public/favicon.svg. Chạy: node scripts/make-icons.mjs
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const svg = readFileSync('public/favicon.svg');
const out = [
  ['public/icon-192.png', 192, false],
  ['public/icon-512.png', 512, false],
  ['public/apple-touch-icon.png', 180, true],
  ['public/icon-maskable-512.png', 512, true],
];
for (const [file, size, square] of out) {
  let img = sharp(svg, { density: 300 }).resize(size, size);
  if (square) img = img.flatten({ background: '#2f7d6d' });
  await img.png().toFile(file);
  console.log('Đã tạo', file);
}
