import { build } from "esbuild";
import { copyFile, cp, mkdir } from "node:fs/promises";

const outdir = "safari/dist";
await mkdir(outdir, { recursive: true });
await build({
  entryPoints: ["safari/mobile.jsx", "src/navigate.js", "src/keyboard.js"],
  outdir,
  entryNames: "[name]",
  bundle: true,
  jsx: "automatic",
  jsxImportSource: "preact",
  target: "safari17.4",
  loader: { ".css": "text" },
});
await copyFile("safari/manifest.json", outdir + "/manifest.json");
await cp("icons", outdir + "/icons", { recursive: true });
for (const name of ["preact", "lucide"])
  await copyFile(
    "node_modules/" + name + "/LICENSE",
    outdir + "/" + name.toUpperCase() + "-LICENSE.txt",
  );
for (const file of ["ads.json", "background.js"])
  await copyFile("safari/" + file, outdir + "/" + file);
