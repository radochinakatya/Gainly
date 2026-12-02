// Рисует иконку Gainly (буква G с жёлтой точкой) и все её варианты: node scripts/make-icons.mjs
import { PNG } from 'pngjs';
import { writeFileSync } from 'node:fs';

const OUT = new URL('../assets/images/', import.meta.url);
const INK = [28, 28, 28];
const PINK = [255, 143, 192];
const SUN = [255, 208, 96];
const CREAM = [251, 246, 236];

/** Что в точке (x, y) глифа: 'ink', 'sun' или null. Единицы: радиус кольца = 1, центр в нуле. */
function glyph(x, y) {
  const d = Math.hypot(x, y);
  const ang = (Math.atan2(y, x) * 180) / Math.PI;
  if (Math.hypot(x - 0.74, y + 0.58) <= 0.15) return 'sun';
  const inGap = ang > -62 && ang < 0;
  if (d >= 0.64 && d <= 1 && !inGap) return 'ink';
  if (x >= 0.1 && x <= 1 && y >= 0 && y <= 0.22) return 'ink';
  return null;
}

/** size — сторона в пикселях, scale — доля холста, которую занимает кольцо, bg — цвет фона или null (прозрачный). */
function render(size, { scale = 0.62, bg = null, mono = false, ink = INK, sun = SUN } = {}) {
  const png = new PNG({ width: size, height: size });
  const SS = 4;
  const R = (size * scale) / 2;
  const cx = size / 2 - R * 0.0;
  const cy = size / 2;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS - cx) / R;
          const y = (py + (sy + 0.5) / SS - cy) / R;
          const hit = glyph(x, y);
          const c = hit === 'sun' ? (mono ? ink : sun) : hit === 'ink' ? ink : bg;
          if (c) {
            r += c[0]; g += c[1]; b += c[2]; a += 255;
          }
        }
      }
      const n = SS * SS;
      const i = (py * size + px) * 4;
      const cov = a / 255;
      png.data[i] = cov ? Math.round(r / cov) : 0;
      png.data[i + 1] = cov ? Math.round(g / cov) : 0;
      png.data[i + 2] = cov ? Math.round(b / cov) : 0;
      png.data[i + 3] = Math.round(a / n);
    }
  }
  return PNG.sync.write(png);
}

const save = (name, buf) => writeFileSync(new URL(name, OUT), buf);
save('icon.png', render(1024, { scale: 0.6, bg: PINK }));
save('android-icon-foreground.png', render(1024, { scale: 0.5 })); // в безопасной зоне адаптивной иконки
save('android-icon-background.png', render(1024, { scale: 0, bg: PINK }));
save('android-icon-monochrome.png', render(1024, { scale: 0.5, mono: true }));
save('splash-icon.png', render(512, { scale: 0.8 }));
save('favicon.png', render(96, { scale: 0.62, bg: PINK }));
console.log('иконки готовы');
