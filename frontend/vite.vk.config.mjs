import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Keep the site's stable app.js/app.css and offline shell independent of VK.
export default defineConfig({
  plugins: [react()],
  build: {
    emptyOutDir: false,
    copyPublicDir: false,
    rollupOptions: { input: "vk.html" },
  },
});
