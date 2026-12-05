import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const proxy = {
  "/net": {
    target: `http://127.0.0.1:${process.env.BTM_PORT ?? "2567"}`,
    ws: true,
    rewrite: (path: string) => path.replace(/^\/net/, ""),
  },
};
export default defineConfig({
  server: { proxy },
  preview: { proxy },
  base: "./",
  plugins: [react()],
  test: { include: ["tests/**/*.test.ts"] },
});
