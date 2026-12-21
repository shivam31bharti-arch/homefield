import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The Python studio serves homefield/web/index.html at "/" and the rest of homefield/web at "/static".
// So the build goes straight into homefield/web and every asset URL starts with /static/.
// Viewers never need Node: the built files are committed.
const API = "http://127.0.0.1:7860";

export default defineConfig({
  plugins: [react()],
  base: "/static/",
  build: {
    outDir: "../homefield/web",
    emptyOutDir: true,
    assetsDir: "assets",
    chunkSizeWarningLimit: 900,
  },
  server: {
    port: 5173,
    proxy: { "/api": API, "/files": API, "/uploads": API },
  },
});
