import { readFile } from "node:fs/promises";
import path from "node:path";

const assets: Record<string, string> = {
  "worker.min.js": "tesseract.js/dist/worker.min.js",
  "eng.traineddata.gz":
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  "tesseract-core-lstm.wasm.js":
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js":
    "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
};
export async function GET(
  _: Request,
  context: { params: Promise<{ asset: string }> },
) {
  const { asset } = await context.params;
  if (!Object.hasOwn(assets, asset)) return new Response(null, { status: 404 });
  const file = await readFile(
    path.join(process.cwd(), "node_modules", assets[asset]),
  );
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": asset.endsWith(".js")
        ? "application/javascript"
        : "application/octet-stream",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
