import { build } from "esbuild";
import { copyFile, cp, mkdir, readFile, writeFile } from "node:fs/promises";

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
// Bundle Safari's MAIN-world session bridge into navigate.js (already in Xcode).
// Add the AV1 codec filter ONLY in simulator builds.
const sessionBridge = await readFile("safari/session-bridge.js", "utf8");
const navigation = await readFile(outdir + "/navigate.js", "utf8");
const manifest = JSON.parse(await readFile("safari/manifest.json", "utf8"));
const page = manifest.content_scripts.find((script) => script.js.includes("navigate.js"));
page.run_at = "document_start";
if (process.argv.includes("--simulator")) {
  const codecFilter = await readFile("safari/simulator-codecs.js", "utf8");
  await writeFile(outdir + "/navigate.js", codecFilter + "\n" + sessionBridge + "\n" + navigation);
} else {
  await writeFile(outdir + "/navigate.js", sessionBridge + "\n" + navigation);
}
await writeFile(outdir + "/manifest.json", JSON.stringify(manifest, null, 2) + "\n");
await cp("icons", outdir + "/icons", { recursive: true });
for (const name of ["preact", "lucide"])
  await copyFile(
    "node_modules/" + name + "/LICENSE",
    outdir + "/" + name.toUpperCase() + "-LICENSE.txt",
  );
for (const file of ["ads.json", "background.js"])
  await copyFile("safari/" + file, outdir + "/" + file);
