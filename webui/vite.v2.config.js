import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Homefield v2: a second front end beside the first one. Same server, same API, other look. It opens at /v2/.
//   npm run dev:v2     http://127.0.0.1:5173/v2/ (needs the studio running on 7860)
//   npm run build:v2   writes homefield/web_v2/app
// Its pictures, clips and fonts live once, in homefield/web_v2/public. The build does not copy them.
const API = "http://127.0.0.1:7860";

export default defineConfig({
  root: "v2",
  plugins: [react()],
  base: "/v2/",
  publicDir: "../../homefield/web_v2/public",
  define: { "import.meta.env.VITE_SITE": '"0"', "import.meta.env.VITE_PROMPT": '""' },      // the online preview has its own config, vite.site.config.js
  build: {
    outDir: "../../homefield/web_v2/app",
    emptyOutDir: true,
    copyPublicDir: false,
    assetsDir: "assets",
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": API, "/files": API, "/uploads": API },
  },
});
