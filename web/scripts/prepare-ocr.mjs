import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const resolve = createRequire(import.meta.url).resolve;
const output = new URL("../public/ocr/", import.meta.url);
const assets = {
  "worker.min.js": "tesseract.js/dist/worker.min.js",
  "eng.traineddata.gz":
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  "tesseract-core-lstm.wasm.js":
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js":
    "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
};

// Vercel functions cannot rely on a complete node_modules at runtime.
// Bundle only the English model and the two CPU variants used by Magic Lens.
mkdirSync(output, { recursive: true });
for (const [name, source] of Object.entries(assets)) {
  copyFileSync(resolve(source), new URL(name, output));
}
