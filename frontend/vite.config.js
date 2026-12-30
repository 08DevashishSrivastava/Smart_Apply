import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backendUrl = env.REACT_APP_BACKEND_URL || process.env.REACT_APP_BACKEND_URL || "http://127.0.0.1:8000";
  return {
    plugins: [react()],
    resolve: {
      alias: { "@": path.resolve(process.cwd(), "src") },
    },
    esbuild: {
      loader: "jsx",
      include: /src[/\\].*\.(js|jsx)$/,
      exclude: [],
    },
    optimizeDeps: {
      entries: ["./index.html"],
      esbuildOptions: {
        loader: {
          ".js": "jsx",
        },
      },
    },
    server: {
      proxy: {
        "/api": {
          target: backendUrl,
          changeOrigin: true,
        },
      },
    },
    define: {
      "process.env.REACT_APP_BACKEND_URL": JSON.stringify(backendUrl),
    },
  };
});
