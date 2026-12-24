import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import tailwind from "bun-plugin-tailwind";

const chrome = Bun.env.CHROME_PATH;

const probe = `
const target = document.getElementById("target");
const parts = [null, "::before", "::after"].map((pseudo) => {
  const style = getComputedStyle(target, pseudo);
  return {
    animation: style.animationName,
    transition: style.transitionDuration,
    shadow: style.boxShadow,
  };
});
const darkSurface = getComputedStyle(document.getElementById("dark")).backgroundColor;
document.getElementById("out").textContent = JSON.stringify({ parts, darkSurface });
`;

const page = (css: string, eink: string) => `<!doctype html>
<html class="dark" data-eink="${eink}">
  <head>
    <style>${css}</style>
    <style>
      @keyframes pulse { to { opacity: 0.5; } }
      #target, #target::before, #target::after {
        content: "";
        animation: pulse 1s infinite;
        transition: opacity 1s;
        box-shadow: 0 0 0.25rem red;
      }
    </style>
  </head>
  <body>
    <div><div id="target"></div></div>
    <div id="dark" class="dark:bg-input/30"></div>
    <pre id="out"></pre>
    <script>${probe}</script>
  </body>
</html>`;

type Probe = {
  parts: { animation: string; transition: string; shadow: string }[];
  darkSurface: string;
};

const transparent = "rgba(0, 0, 0, 0)";

describe.skipIf(!chrome)(
  "the built theme in a real Chrome (CHROME_PATH)",
  () => {
    let css = "";
    let dir = "";

    beforeAll(async () => {
      const build = await Bun.build({
        entrypoints: [join(import.meta.dir, "globals.css")],
        plugins: [tailwind],
      });

      css = (await build.outputs[0]?.text()) ?? "";
      dir = await mkdtemp(join(tmpdir(), "hangman-theme-"));
    });

    const render = async (eink: string): Promise<Probe> => {
      const file = join(dir, `${eink}.html`);
      await Bun.write(file, page(css, eink));

      const run = Bun.spawn(
        [
          chrome ?? "",
          "--headless=new",
          "--disable-gpu",
          "--no-sandbox",
          "--dump-dom",
          `file://${file}`,
        ],
        { stdout: "pipe", stderr: "ignore" },
      );

      const dom = await new Response(run.stdout).text();
      const out = /<pre id="out">(.*?)<\/pre>/s.exec(dom)?.[1] ?? "{}";

      return JSON.parse(out.replaceAll("&quot;", '"'));
    };

    test.each(["bw", "colour"])(
      "e-ink %s stops animations, transitions and shadows on elements and their ::before and ::after",
      async (eink) => {
        const { parts } = await render(eink);

        expect(parts).toEqual(
          Array(3).fill({
            animation: "none",
            transition: "0s",
            shadow: "none",
          }),
        );
      },
      20_000,
    );

    test("with e-ink off, elements and their pseudo-elements keep their motion", async () => {
      const { parts } = await render("off");

      expect(parts.map((part) => part.animation)).toEqual(
        Array(3).fill("pulse"),
      );
    }, 20_000);

    test.each([
      ["off", true],
      ["bw", false],
      ["colour", false],
    ])(
      "dark: utilities apply under .dark with e-ink %s: %p",
      async (eink, applies) => {
        const { darkSurface } = await render(eink);

        expect(darkSurface !== transparent).toBe(applies);
      },
      20_000,
    );
  },
);
