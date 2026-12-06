import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

export default defineConfig({
  plugins: [react()],
  envDir: projectRoot,
  cacheDir: process.env.STUDYLOOP_VITE_CACHE_DIR || resolve(projectRoot, "node_modules/.vite"),
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "three-engine",
              test: /node_modules[\\/]three[\\/]/,
              priority: 40,
              maxSize: 400_000,
            },
            {
              name: "fiber-runtime",
              test: /node_modules[\\/]@react-three[\\/]fiber[\\/]/,
              priority: 35,
              maxSize: 180_000,
            },
            {
              name: "react-vendor",
              test: /node_modules[\\/](?:react|react-dom|scheduler|use-sync-external-store)[\\/]/,
              priority: 30,
              maxSize: 320_000,
            },
            {
              name: "router-vendor",
              test: /node_modules[\\/](?:react-router|react-router-dom|@remix-run[\\/]router)[\\/]/,
              priority: 20,
              maxSize: 240_000,
            },
            {
              name: "state-vendor",
              test: /node_modules[\\/](?:@reduxjs[\\/]toolkit|react-redux|redux|redux-thunk|immer|reselect)[\\/]/,
              priority: 20,
              maxSize: 240_000,
            },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    proxy: { "/api": "http://127.0.0.1:4000" },
  },
});
