import express, { Express } from 'express';
import path from 'path';
import fs from 'fs/promises';
import { authRoutes } from './authRoutes.js';
import { projectRoutes } from './projectRoutes.js';

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,120}$/;

function resolveSafeFile(baseDir: string, id: string, ext: string): string | null {
  if (!SAFE_ID_PATTERN.test(id)) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, `${id}${ext}`);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) return null;
  return resolvedTarget;
}

export function registerApiRoutes(app: Express, paparDir: string) {
  app.use(express.json({ limit: '50mb' }));

  const ensureDir = async () => {
    try {
      await fs.mkdir(paparDir, { recursive: true });
    } catch (err) {
      console.error('Failed to create papar directory:', err);
    }
  };
  void ensureDir();

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', runtime: process.env.VERCEL ? 'vercel' : 'node' });
  });

  // Mount auth & project routes
  app.use('/api/auth', authRoutes);
  app.use('/api/projects', projectRoutes);

  // Publish endpoint to write the HTML file directly to the papar directory
  app.post('/api/publish', async (req, res) => {
    try {
      const { id, html } = req.body || {};
      if (typeof id !== 'string' || typeof html !== 'string' || !id || !html) {
        return res.status(400).json({ error: 'Missing id or html content' });
      }

      const filePath = resolveSafeFile(paparDir, id, '.html');
      const disabledPath = resolveSafeFile(paparDir, id, '.html.disabled');
      if (!filePath || !disabledPath) {
        return res.status(400).json({ error: 'Invalid project id format' });
      }

      await ensureDir();
      try {
        await fs.unlink(disabledPath);
      } catch {
        // Ignore missing disabled file
      }

      await fs.writeFile(filePath, html, 'utf-8');
      res.json({ success: true, url: `/s/${id}` });
    } catch (err) {
      console.error('Publish error:', err);
      res.status(500).json({ error: 'Failed to publish file' });
    }
  });

  // Preview endpoint to save a temporary preview file for same-origin testing
  app.post('/api/preview', async (req, res) => {
    try {
      const { html } = req.body || {};
      if (typeof html !== 'string' || !html) {
        return res.status(400).json({ error: 'Missing html content' });
      }

      const previewId = `preview_${Math.random().toString(36).substring(2, 10)}`;
      const filePath = resolveSafeFile(paparDir, previewId, '.html');
      if (!filePath) {
        return res.status(500).json({ error: 'Failed to generate preview path' });
      }

      await ensureDir();
      await fs.writeFile(filePath, html, 'utf-8');

      // Cleanup old preview files older than 15 mins
      try {
        const files = await fs.readdir(paparDir);
        const now = Date.now();
        for (const file of files) {
          if (file.startsWith('preview_') && file.endsWith('.html')) {
            const fPath = path.resolve(paparDir, file);
            if (!fPath.startsWith(path.resolve(paparDir) + path.sep)) continue;
            const stat = await fs.stat(fPath);
            if (now - stat.mtimeMs > 15 * 60 * 1000) {
              await fs.unlink(fPath);
            }
          }
        }
      } catch (cleanErr) {
        console.warn('Dynamic preview cleanup failed:', cleanErr);
      }

      res.json({ success: true, url: `/s/${previewId}` });
    } catch (err) {
      console.error('Preview endpoint error:', err);
      res.status(500).json({ error: 'Failed to save temporary preview' });
    }
  });

  // Toggle publish status on disk
  app.post('/api/publish/toggle', async (req, res) => {
    try {
      const { id, enabled } = req.body || {};
      if (typeof id !== 'string' || !id) {
        return res.status(400).json({ error: 'Missing id' });
      }

      const activePath = resolveSafeFile(paparDir, id, '.html');
      const disabledPath = resolveSafeFile(paparDir, id, '.html.disabled');
      if (!activePath || !disabledPath) {
        return res.status(400).json({ error: 'Invalid project id format' });
      }

      if (enabled) {
        try {
          await fs.rename(disabledPath, activePath);
        } catch {
          try {
            await fs.access(activePath);
          } catch {
            return res.status(404).json({ error: 'Published file not found on disk' });
          }
        }
      } else {
        try {
          await fs.rename(activePath, disabledPath);
        } catch {
          try {
            await fs.access(disabledPath);
          } catch {
            return res.status(404).json({ error: 'Published file not found on disk' });
          }
        }
      }

      res.json({ success: true, enabled: Boolean(enabled) });
    } catch (err) {
      console.error('Toggle publish error:', err);
      res.status(500).json({ error: 'Failed to toggle publish status' });
    }
  });

  // Serve papar directory statically
  app.use('/papar', express.static(paparDir));

  // Support shortlink route /s/:id
  app.get('/s/:id', async (req, res, next) => {
    const id = req.params.id;
    if (id.includes('.')) {
      return next();
    }
    const filePath = resolveSafeFile(paparDir, id, '.html');
    const disabledPath = resolveSafeFile(paparDir, id, '.html.disabled');
    if (!filePath || !disabledPath) {
      return next();
    }
    try {
      await fs.access(filePath);
      res.setHeader('Content-Type', 'text/html');
      return res.sendFile(filePath);
    } catch {
      try {
        await fs.access(disabledPath);
        res.setHeader('Content-Type', 'text/html');
        return res.send(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Experience Paused - AR Forge</title>
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <style>
                body { margin: 0; padding: 0; background-color: #0A0A0B; color: #FFFFFF; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; text-align: center; }
                .container { max-width: 400px; width: 85%; padding: 40px 24px; background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 24px; box-shadow: 0 20px 50px rgba(0,0,0,0.5); }
                .icon { font-size: 48px; margin-bottom: 20px; }
                h1 { font-size: 20px; font-weight: 800; margin: 0 0 10px 0; letter-spacing: -0.02em; color: #fbbf24; }
                p { font-size: 13px; line-height: 1.6; color: #A1A1AA; margin: 0 0 24px 0; }
                .badge { display: inline-block; padding: 6px 14px; background: rgba(251, 191, 36, 0.1); border: 1px solid rgba(251, 191, 36, 0.2); border-radius: 50px; font-size: 10px; font-weight: bold; color: #fbbf24; text-transform: uppercase; letter-spacing: 0.05em; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="icon">🔒</div>
                <div class="badge" style="margin-bottom: 16px;">Publish Status: Offline</div>
                <h1>Experience Paused</h1>
                <p>The creator has temporarily disabled or paused this WebAR experience. Please check back later or contact the owner.</p>
              </div>
            </body>
          </html>
        `);
      } catch {
        next();
      }
    }
  });

  // Serve raw published html files at /papar/:id (without extension) if they exist
  app.get('/papar/:id', async (req, res, next) => {
    const id = req.params.id;
    if (id.includes('.')) {
      return next();
    }
    const filePath = resolveSafeFile(paparDir, id, '.html');
    if (!filePath) {
      return next();
    }
    try {
      await fs.access(filePath);
      res.setHeader('Content-Type', 'text/html');
      return res.sendFile(filePath);
    } catch {
      next();
    }
  });
}
