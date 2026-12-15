const { PNG } = require("pngjs");
const fs = require("node:fs");
const manifest = require("node:path").resolve(
  "cloud-assets/manifest.webmanifest",
);
const cfg = JSON.parse(fs.readFileSync(manifest));
cfg.id = "/";
cfg.lang = "ru";
cfg.icons = [];
function pixel(x, y) {
  if (Math.hypot(x, y) > 37) return [16, 16, 17];
  const eye =
    Math.hypot(Math.abs(x) - 14, y - Math.max(-11, Math.min(-5, y))) <= 3.4;
  const smile =
    y > 4 && Math.abs(x) < 20 && Math.abs(Math.hypot(x, y + 3) - 21) < 3;
  if (eye || smile) return [16, 16, 17];
  return x < 0 ? [194, 255, 69] : [182, 154, 255];
}
for (const size of [180, 192, 512]) {
  const png = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const rgb = [0, 0, 0];
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 3; i++) {
          const color = pixel(
            ((x + (i + 0.5) / 3) * 100) / size - 50,
            ((y + (j + 0.5) / 3) * 100) / size - 50,
          );
          for (let k = 0; k < 3; k++) rgb[k] += color[k] / 9;
        }
      png.data.set([...rgb.map(Math.round), 255], (y * size + x) * 4);
    }
  const src = "/icon" + size + ".png";
  fs.writeFileSync("cloud-assets" + src, PNG.sync.write(png));
  if (size !== 180)
    cfg.icons.push({
      src,
      sizes: size + "x" + size,
      type: "image/png",
      purpose: "any maskable",
    });
}
fs.writeFileSync(manifest, JSON.stringify(cfg));
