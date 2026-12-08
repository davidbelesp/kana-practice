import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  cacheDir: "node_modules/.vite-app",
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["kana.svg"],
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2,mp3}"],
      },
      manifest: {
        name: "Kana Practice",
        short_name: "Kana",
        description: "Master Japanese Hiragana and Katakana",
        theme_color: "#101111",
        background_color: "#101111",
        display: "standalone",
        icons: [
          {
            src: "kana.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
    }),
  ],
  base: process.env.VITE_BASE_PATH ?? (process.env.GITHUB_ACTIONS === "true" ? "/kana-practice/" : "/"),
});
