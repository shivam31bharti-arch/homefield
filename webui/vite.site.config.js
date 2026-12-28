import { copyFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The online preview of version 1: the same pages, with site/api.js in the place of the studio.
//   npm run build:site   writes webui/dist/site, which goes to the folder v1 of the gh-pages branch
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const HOME = "https://toolod-glitch.github.io/homefield/v1/";
const TITLE = "Homefield version 1: a free AI studio that runs on your own computer";
const TEXT = "See the first design of Homefield in your browser: video, pictures, short films, talking photos, voices and music with open models. Free and open source.";
// what the studio sends as a header (a page on GitHub Pages can only set it here)
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";

// The prompt people paste into their AI helper is written once, in the README.
const prompt = readFileSync(here("../README.md"), "utf8").match(/```\r?\n(Install Homefield[\s\S]*?)\r?\n```/)[1].replace(/\r/g, "");

const site = {
  name: "homefield-site",
  enforce: "pre",
  resolveId(source, importer) {      // every page asks site/api.js instead of the studio's own API
    if (!/(^|\/)api$/.test(source) || !importer || importer.replace(/\\/g, "/").includes("/webui/site/")) return null;
    return here("site/api.js");
  },
  transformIndexHtml: {
    order: "pre",
    handler: (html) => html
      .replace("/static/favicon.svg", "./favicon.svg")
      .replace(/<title>.*?<\/title>/, `<title>${TITLE}</title>`)
      .replace('<meta charset="utf-8" />', `<meta charset="utf-8" />\n  <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n  <meta name="referrer" content="no-referrer" />`)
      .replace("</head>", `  <meta name="description" content="${TEXT}" />
  <link rel="canonical" href="${HOME}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${HOME}" />
  <meta property="og:title" content="${TITLE}" />
  <meta property="og:description" content="${TEXT}" />
  <meta property="og:image" content="${HOME}share.jpg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
</head>`),
  },
  closeBundle() { copyFileSync(here("site/share.jpg"), here("dist/site/share.jpg")); },
};

export default defineConfig({
  plugins: [site, react()],
  base: "./",
  define: { "import.meta.env.VITE_SITE": '"1"', "import.meta.env.VITE_PROMPT": JSON.stringify(prompt) },
  build: { outDir: "dist/site", emptyOutDir: true, assetsDir: "assets", chunkSizeWarningLimit: 900 },
});
