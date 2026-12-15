import federation from "@originjs/vite-plugin-federation";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";

// Vite 6, not 8: originjs federation leaves remote CSS unresolved under Vite 8
// (Rolldown), and the remote fails to load. ohcnetwork's own plugs use Vite 6.
export default defineConfig({
  envPrefix: "REACT_",
  plugins: [
    federation({
      name: "care_auth_fe",
      filename: "remoteEntry.js",
      exposes: {
        "./manifest": "./src/manifest.tsx",
      },
      // A subset of what care_fe 3.1 shares, so toasts use the host's Toaster
      // and strings come from the host's i18n instance.
      shared: [
        "react",
        "react-dom",
        "react-i18next",
        "@tanstack/react-query",
        "sonner",
      ],
    }),
    react(),
  ],
  build: {
    target: "esnext",
    minify: true,
    cssCodeSplit: false,
    // No dependency preloading: Vite would emit root-absolute "/assets/..."
    // preload URLs, which resolve against the host page's origin, not the
    // plug's. Dynamic imports themselves are relative and load correctly.
    modulePreload: false,
    rollupOptions: {
      output: {
        format: "esm",
      },
      input: {
        main: "./src/index.tsx",
      },
    },
  },
  preview: {
    port: 4232,
    strictPort: true,
    allowedHosts: true,
    host: "127.0.0.1",
    cors: {
      origin: "*",
      methods: "GET,HEAD",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
