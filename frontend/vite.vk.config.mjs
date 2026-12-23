import { defineConfig } from "vite";

// One synchronous bootstrap for both server-rendered pages and the regular React app.
export default defineConfig({
  build: {
    emptyOutDir: false,
    copyPublicDir: false,
    lib: { entry: "src/vk/platform.ts", formats: ["iife"], name: "RacionVK", fileName: () => "assets/vk-shell.js" },
  },
});
