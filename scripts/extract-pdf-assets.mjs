// Render PDF pages to PNG using pdfjs-dist + @napi-rs/canvas.
// Usage: node scripts/extract-pdf-assets.mjs <input.pdf> <outDir> [scale]
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const [input, outDir, scaleArg] = process.argv.slice(2);
if (!input || !outDir) {
  console.error("usage: node extract-pdf-assets.mjs <input.pdf> <outDir> [scale]");
  process.exit(1);
}
const scale = Number(scaleArg ?? 2);
mkdirSync(outDir, { recursive: true });

const doc = await getDocument({
  url: input,
  useSystemFonts: true,
}).promise;

console.log(`pages: ${doc.numPages}`);

for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  const out = join(outDir, `page-${String(p).padStart(2, "0")}.png`);
  writeFileSync(out, canvas.toBuffer("image/png"));
  console.log(`wrote ${out} (${canvas.width}x${canvas.height})`);
}
