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
