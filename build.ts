import { rm } from "node:fs/promises";
import path from "node:path";

import tailwind from "bun-plugin-tailwind";

// public/ is where Vercel serves static files from
const outdir = path.join(process.cwd(), "public");

await rm(outdir, { recursive: true, force: true });

const entrypoints = [...new Bun.Glob("src/**/*.html").scanSync()];

const result = await Bun.build({
  entrypoints,
  outdir,
  plugins: [tailwind],
  minify: true,
  target: "browser",
  sourcemap: "linked",
  // Inlines BUN_PUBLIC_* variables, as the dev server does (bunfig.toml)
  env: "BUN_PUBLIC_*",
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
});

for (const output of result.outputs) {
  console.log(
    ` ${path.relative(process.cwd(), output.path)}  ${(output.size / 1024).toFixed(1)} KB`,
  );
}
