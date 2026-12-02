// Trim white/transparent borders from a PNG.
// Usage: node scripts/trim-png.mjs <in.png> <out.png>
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";

const [input, output] = process.argv.slice(2);
const img = await loadImage(input);
const canvas = createCanvas(img.width, img.height);
const ctx = canvas.getContext("2d");
ctx.drawImage(img, 0, 0);
const { data, width, height } = ctx.getImageData(0, 0, img.width, img.height);

const isBg = (i) => {
  const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
  return a < 10 || (r > 245 && g > 245 && b > 245);
};

let minX = width, minY = height, maxX = -1, maxY = -1;
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    if (!isBg((y * width + x) * 4)) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
}
if (maxX < 0) { console.error("empty image"); process.exit(1); }

const pad = 8;
minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
maxX = Math.min(width - 1, maxX + pad); maxY = Math.min(height - 1, maxY + pad);
const w = maxX - minX + 1, h = maxY - minY + 1;

const out = createCanvas(w, h);
const octx = out.getContext("2d");
octx.drawImage(img, minX, minY, w, h, 0, 0, w, h);
writeFileSync(output, out.toBuffer("image/png"));
console.log(`trimmed ${width}x${height} -> ${w}x${h} at (${minX},${minY})`);
