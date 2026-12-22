import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  base: "/theride/",

  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        studio: resolve(import.meta.dirname, "theride-studio/index.html"),
      },

      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/@supabase/")) return "supabase";
          if (id.includes("/node_modules/three/")) return "three";
        },
      },
    },
  },
});
