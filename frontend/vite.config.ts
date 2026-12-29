import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    // The app calls /api/... relative, which nginx proxies in production.
    // In dev, forward it to the local backend (DEFAULT_PORT in backend/src/index.ts).
    proxy: {
      "/healthz": process.env.VITE_API_TARGET || "http://localhost:5055",
      "/api": process.env.VITE_API_TARGET || "http://localhost:5055",
    },
  },
  plugins: [
    react(),
    mode === 'development' &&
    componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
