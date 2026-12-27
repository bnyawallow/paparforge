import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { registerApiRoutes } from "./src/server/apiApp.js";

async function startServer() {
  const app = express();
  const PORT = 3000;

  const isProd = process.env.NODE_ENV === "production";
  const publicDir = isProd ? path.join(process.cwd(), "dist") : path.join(process.cwd(), "public");
  const paparDir = isProd
    ? path.join(process.cwd(), "papar_data", "papar")
    : path.join(publicDir, "papar");

  registerApiRoutes(app, paparDir);

  // Serve MediaPipe FaceLandmarker bundle, WASM, and model with proper MIME types and browser caching
  const mediapipeDir = path.join(publicDir, "mediapipe");
  app.use(
    "/mediapipe",
    express.static(mediapipeDir, {
      maxAge: "7d",
      immutable: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".wasm")) {
          res.setHeader("Content-Type", "application/wasm");
        } else if (filePath.endsWith(".mjs")) {
          res.setHeader("Content-Type", "text/javascript; charset=utf-8");
        } else if (filePath.endsWith(".task")) {
          res.setHeader("Content-Type", "application/octet-stream");
        }
        res.setHeader("Cache-Control", "public, max-age=604800, immutable");
      },
    })
  );

  // Vite middleware for development
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
