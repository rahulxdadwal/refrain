import { build } from "esbuild";
import { copyFile, cp, mkdir } from "node:fs/promises";

await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["src/music.jsx", "src/worker.js", "src/navigate.js", "src/keyboard.js"],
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
await copyFile("node_modules/preact/LICENSE", "dist/PREACT-LICENSE.txt");
await cp("icons", "dist/icons", { recursive: true });
