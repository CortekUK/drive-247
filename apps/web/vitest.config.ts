import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@d247-promo": fileURLToPath(new URL("../../supabase/functions/_shared", import.meta.url)),
    },
  },
});
