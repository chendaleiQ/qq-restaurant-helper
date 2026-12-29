import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

export default defineConfig({
  define: {
    __RESTAURANT_DATA__: readFileSync("public/data/official-data.json", "utf8"),
  },
  base:
    process.env.VITE_BASE_PATH ??
    (process.env.NODE_ENV === "production" ? "/qq-restaurant-helper/" : "/"),
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "offline-shell",
      apply: "build",
      closeBundle() {
        // Cache the hashed entry files on first install, before the app is controlled.
        const html = readFileSync("dist/index.html", "utf8");
        const assets = [
          ...html.matchAll(/(?:src|href)="[^"]*?(assets\/[^"]+)"/g),
        ].map((m) => "./" + m[1]);
        if (assets.length < 2) throw Error("入口资源缺失");
        const worker = readFileSync("public/sw.js", "utf8");
        const id = createHash("sha256")
          .update(html + worker)
          .update(readFileSync("dist/manifest.webmanifest"))
          .digest("hex")
          .slice(0, 12);
        writeFileSync(
          "dist/sw.js",
          worker
            .replace("__BUILD__", id)
            .replace('"__ASSETS__"', JSON.stringify(assets).slice(1, -1)),
        );
      },
    },
  ],
});
