import { readFile, writeFile, copyFile } from "node:fs/promises";
import { schemaVersion } from "../dist/database.js";
import { digest } from "./installation.mjs";
import { build } from "esbuild";
import { z } from "zod";

// Vite shares React chunks between views. Fold those imports into each offline resource.
const assets = new URL("../dist/assets/", import.meta.url);
const asset = z.object({
  file: z.string(),
  name: z.string().optional(),
  isEntry: z.boolean().optional(),
});
const manifest = z
  .record(z.string(), asset)
  .parse(
    JSON.parse(await readFile(new URL(".vite/manifest.json", assets), "utf8")),
  );
const css = await readFile(new URL(manifest["style.css"].file, assets), "utf8");
await Promise.all(
  Object.values(manifest)
    .filter((entry) => entry.isEntry)
    .map(async (entry) => {
      if (!entry.name) throw Error(`Missing view name for ${entry.file}`);
      const {
        outputFiles: [script],
      } = await build({
        entryPoints: [`dist/assets/${entry.file}`],
        bundle: true,
        format: "esm",
        minify: true,
        write: false,
        platform: "browser",
        target: "es2022",
        supported: { "inline-script": true },
      });
      const html = `<style>${css.replace(/<\/style/gi, "<\\/style")}</style>
<div id="root"></div>
<script type="module">${script.text}</script>`;
      await writeFile(new URL(`${entry.name}.html`, assets), html);
    }),
);

// The stdio release never starts Skybridge's Vite development server.
await build({
  entryPoints: {
    desktop: "dist/__entry.js",
    cli: "dist/cli.js",
    acp: "dist/acp.js",
  },
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  external: ["vite"],
  banner: {
    js: `// Coordinator schema ${schemaVersion}\nimport {createRequire as _require} from "node:module"; const require=_require(import.meta.url);`,
  },
});
await copyFile("scripts/tools.json", "dist/tools.json");
// Written last so that an incomplete build cannot be activated.
await writeFile("dist/build-id.txt", `${digest("dist")}\n`);
