import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The online preview of version 2 (GitHub Pages): the same pages, with v2/site/api.js in the place of the studio.
//   npm run build:site   writes webui/dist/site, which goes to the gh-pages branch
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const HOME = "https://shivam31bharti-arch.github.io/homefield/";
const TITLE = "Homefield: a free AI studio that runs on your own computer";
const TEXT = "Type a scene and your PC films it. Video, pictures, voices and music with open models. Free and open source. See version 2 in your browser, then download it.";
// what guard.py sends as a header in the studio (a page on GitHub Pages can only set it here)
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";

// The prompt people paste into OpenCode is written once, in the README.
const prompt = readFileSync(here("../README.md"), "utf8").match(/```\r?\n(Install Homefield[\s\S]*?)\r?\n```/)[1].replace(/\r/g, "");

const site = {
  name: "homefield-site",
  enforce: "pre",
  resolveId(source, importer) {      // every page asks v2/site/api.js instead of the studio's own API
    if (!/(^|\/)api$/.test(source) || !importer || importer.replace(/\\/g, "/").includes("/v2/site/")) return null;
    return here("v2/site/api.js");
  },
  transformIndexHtml: (html) => html
    .replace(/<title>.*?<\/title>/, `<title>${TITLE}</title>`)
    .replace(/(<meta name="description" content=").*?(")/, `$1${TEXT}$2`)
    .replace('<meta charset="utf-8" />', `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="no-referrer" />`)
    .replace("</head>", `  <link rel="canonical" href="${HOME}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${HOME}" />
    <meta property="og:title" content="${TITLE}" />
    <meta property="og:description" content="${TEXT}" />
    <meta property="og:image" content="${HOME}shots/share.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
  </head>`),
  closeBundle() {
    cpSync(here("v2/site/shots"), here("dist/site/shots"), { recursive: true });
    writeFileSync(here("dist/site/.nojekyll"), "");
  },
};

export default defineConfig({
  root: "v2",
  plugins: [site, react()],
  base: "./",
  publicDir: "../../homefield/web_v2/public",
  define: { "import.meta.env.VITE_SITE": '"1"', "import.meta.env.VITE_PROMPT": JSON.stringify(prompt) },
  build: { outDir: "../dist/site", emptyOutDir: true, assetsDir: "assets" },
});
