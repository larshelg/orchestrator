import { readFile, writeFile, copyFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { cloudCatalog } from "../dist/cloud-catalog.js";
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
assert.deepEqual(
  Object.values(manifest)
    .filter((e) => e.isEntry)
    .map((e) => e.name)
    .sort(),
  ["show-board", "show-mission-control"],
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
    cloud: "dist/cloud-gateway.js",
    review: "scripts/dot-foreground.mjs",
  },
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  external: ["vite"],
  banner: {
    js: `// Coordinator schema ${schemaVersion}\n// Coordinator cloud v2\n// Coordinator views v2\n// Coordinator review v1\nimport {createRequire as _require} from "node:module"; const require=_require(import.meta.url);`,
  },
});
await copyFile("scripts/tools.json", "dist/tools.json");

const expected = z
  .array(z.string())
  .parse(JSON.parse(await readFile("scripts/cloud-tools.json", "utf8")));
for (const mode of ["oauth", "private"]) {
  const catalog = await cloudCatalog(mode);
  assert.deepEqual(
    catalog.tools.map((tool) => tool.name),
    expected,
    "Review the cloud Worker allowlist",
  );
  await writeFile(
    mode === "private"
      ? "dist/cloud-private-tools.json"
      : "dist/cloud-tools.json",
    `${JSON.stringify(catalog, null, 2)}\n`,
  );
}
// Written last so that an incomplete build cannot be activated.
await writeFile("dist/build-id.txt", `${digest("dist")}\n`);
