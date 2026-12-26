// Custom minimalist invoice & percentage icon for vn-vat-invoice (#f5f3ec ink on #2f5746 sage, #d9a441 accent).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const stroke = n * 0.042;
  const dotR = n * 0.056;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x + 0.5;
      const v = y + 0.5;
      // Clean geometric receipt frame
      const dTop = distToSegment(u, v, n * 0.24, n * 0.20, n * 0.76, n * 0.20);
      const dBot = distToSegment(u, v, n * 0.24, n * 0.80, n * 0.76, n * 0.80);
      const dLeft = distToSegment(u, v, n * 0.24, n * 0.20, n * 0.24, n * 0.80);
      const dRight = distToSegment(u, v, n * 0.76, n * 0.20, n * 0.76, n * 0.80);
      const frame = Math.min(dTop, dBot, dLeft, dRight) < stroke;
      // Diagonal % slash + two dots in warm gold
      const slash = distToSegment(u, v, n * 0.37, n * 0.65, n * 0.63, n * 0.35) < stroke * 0.95;
      const dot1 = Math.hypot(u - n * 0.39, v - n * 0.38) < dotR;
      const dot2 = Math.hypot(u - n * 0.61, v - n * 0.62) < dotR;
      const isAccent = slash || dot1 || dot2;
      const color = isAccent ? 0xd9a441 : frame ? 0xf5f3ec : 0x2f5746;
      data.writeUIntBE(color, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
