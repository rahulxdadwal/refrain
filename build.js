import { build } from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";

await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["src/music.jsx", "src/worker.js"],
  outdir: "dist",
  bundle: true,
  jsx: "automatic",
  jsxImportSource: "preact",
  target: "chrome120",
  loader: { ".css": "text" },
  legalComments: "eof",
});
await copyFile("manifest.json", "dist/manifest.json");
await copyFile("node_modules/lucide/LICENSE", "dist/LUCIDE-LICENSE.txt");
