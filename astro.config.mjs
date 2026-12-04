import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import node from "@astrojs/node";

import tailwind from "@astrojs/tailwind";

// https://astro.build/config
export default defineConfig({
  output: "server",
  integrations: [react(), tailwind()],
  vite: {
    server: {
      hmr: {
        clientPort: 4321,
      },
    },
  },
  adapter: node({
    mode: "standalone",
  }),
});
