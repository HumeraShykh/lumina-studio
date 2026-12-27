import node from "@astrojs/node";
import react from "@astrojs/react";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

const hosted = Boolean(process.env.VERCEL);

export default defineConfig({
  output: "server",
  session: false,
  adapter: hosted
    ? vercel({
        maxDuration: 60,
        includeFiles: [
          "./src/fonts/LiberationSans-Regular.ttf",
          "./src/fonts/NotoNaskhArabic-Regular.ttf",
          "./public/demo/preview.mp4",
        ],
      })
    : node({ mode: "standalone" }),
  integrations: [react()],
  server: { host: "127.0.0.1", port: 3000 },
  vite: {
    plugins: [tailwindcss()],
    ssr: {
      external: ["@electric-sql/pglite", "pg"],
    },
  },
});
