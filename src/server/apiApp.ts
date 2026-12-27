import express, { Express } from 'express';
import path from 'path';
import fs from 'fs/promises';
import { authRoutes } from './authRoutes.js';
import { projectRoutes } from './projectRoutes.js';
import { db } from './db.js';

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

  // Allowlisted HTTPS proxy for external 3D models & thumbnails when browser CORS/hotlink fails
  const ALLOWED_PROXY_HOSTS = new Set([
    'raw.githubusercontent.com',
    'cdn.jsdelivr.net',
    'threejs.org',
    'modelviewer.dev',
    'kenney.nl',
    'cdn.polyhaven.com',
  ]);
  const MAX_PROXY_BYTES = 25 * 1024 * 1024;

  app.get('/api/asset-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      return res.status(400).json({ error: 'Missing url parameter' });
    }

    let target: URL;
    try {
      target = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: 'Invalid URL' });
    }

    if (target.protocol !== 'https:' || !ALLOWED_PROXY_HOSTS.has(target.hostname.toLowerCase())) {
      return res.status(403).json({ error: 'Host not permitted by asset proxy' });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
      const upstream = await fetch(target.toString(), {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': 'papar-forge-asset-proxy/1.0',
        },
      });
      clearTimeout(timeoutId);

      // Re-verify final URL after redirects to prevent SSRF via open redirect
      try {
        const finalUrl = new URL(upstream.url || target.toString());
        if (finalUrl.protocol !== 'https:' || !ALLOWED_PROXY_HOSTS.has(finalUrl.hostname.toLowerCase())) {
          return res.status(403).json({ error: 'Redirect target not permitted' });
        }
      } catch {
        return res.status(403).json({ error: 'Invalid redirect target' });
      }

      if (!upstream.ok) {
        return res.status(upstream.status).json({ error: `Upstream returned ${upstream.status}` });
      }

      const contentLength = Number(upstream.headers.get('content-length') || '0');
      if (contentLength > MAX_PROXY_BYTES) {
        return res.status(413).json({ error: 'Asset exceeds maximum proxy size' });
      }

      const rawCt = (upstream.headers.get('content-type') || 'application/octet-stream').toLowerCase();
      const allowedCt =
        rawCt.startsWith('model/') ||
        rawCt.startsWith('image/') ||
        rawCt.includes('octet-stream') ||
        rawCt.includes('application/json') ||
        rawCt.startsWith('text/plain');
      if (!allowedCt) {
        return res.status(415).json({ error: `Unsupported content type: ${rawCt}` });
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > MAX_PROXY_BYTES) {
        return res.status(413).json({ error: 'Asset exceeds maximum proxy size' });
      }

      res.setHeader('Content-Type', rawCt);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.send(Buffer.from(arrayBuf));
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err?.name === 'AbortError') {
        return res.status(504).json({ error: 'Upstream request timed out' });
      }
      return res.status(502).json({ error: 'Failed to fetch upstream asset' });
    }
  });

  // Mount auth & project routes
  app.use('/api/auth', authRoutes);
  app.use('/api/projects', projectRoutes);

  // Publish endpoint to write the HTML file directly to the papar directory and persist in SQLite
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

      db.prepare(`
        INSERT INTO published_experiences (id, html, enabled, updated_at)
        VALUES (?, ?, 1, CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET
          html = excluded.html,
          enabled = 1,
          updated_at = CURRENT_TIMESTAMP
      `).run(id, html);

      await ensureDir();
      try {
        await fs.unlink(disabledPath);
      } catch {
        // Ignore missing disabled file
      }

      await fs.writeFile(filePath, html, 'utf-8');
      res.json({ success: true, id, url: `/s/${id}`, persisted: true });
    } catch (err) {
      console.error('Publish error:', err);
      res.status(500).json({ error: 'Failed to publish experience' });
    }
  });

  // Live publish verification endpoint
  app.get('/api/publish/:id/verify', async (req, res) => {
    const id = req.params.id;
    if (!SAFE_ID_PATTERN.test(id)) {
      return res.status(400).json({ exists: false, enabled: false, error: 'Invalid id format' });
    }
    const filePath = resolveSafeFile(paparDir, id, '.html');
    const row = db
      .prepare('SELECT enabled, LENGTH(html) as sizeBytes FROM published_experiences WHERE id = ?')
      .get(id) as { enabled: number; sizeBytes: number } | undefined;

    if (row) {
      return res.json({
        exists: true,
        enabled: row.enabled === 1,
        sizeBytes: row.sizeBytes || 0,
        url: `/s/${id}`,
      });
    }

    if (filePath) {
      try {
        const stat = await fs.stat(filePath);
        return res.json({ exists: true, enabled: true, sizeBytes: stat.size, url: `/s/${id}` });
      } catch {
        // Not on disk either
      }
    }

    return res.status(404).json({ exists: false, enabled: false, url: `/s/${id}` });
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

  // Toggle publish status on disk and SQLite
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

      const nextEnabled = Boolean(enabled);
      const dbRow = db
        .prepare('SELECT html FROM published_experiences WHERE id = ?')
        .get(id) as { html: string } | undefined;

      if (dbRow) {
        db.prepare('UPDATE published_experiences SET enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
          .run(nextEnabled ? 1 : 0, id);
      }

      await ensureDir();

      if (nextEnabled) {
        try {
          await fs.rename(disabledPath, activePath);
        } catch {
          try {
            await fs.access(activePath);
          } catch {
            if (dbRow) {
              await fs.writeFile(activePath, dbRow.html, 'utf-8');
            } else {
              return res.status(404).json({ error: 'Published experience not found' });
            }
          }
        }
      } else {
        try {
          await fs.rename(activePath, disabledPath);
        } catch {
          try {
            await fs.access(disabledPath);
          } catch {
            if (dbRow) {
              await fs.writeFile(disabledPath, dbRow.html, 'utf-8');
            } else {
              return res.status(404).json({ error: 'Published experience not found' });
            }
          }
        }
      }

      res.json({ success: true, enabled: nextEnabled });
    } catch (err) {
      console.error('Toggle publish error:', err);
      res.status(500).json({ error: 'Failed to toggle publish status' });
    }
  });

  // Serve papar directory statically
  app.use('/papar', express.static(paparDir));

  const pausedHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Experience Paused - papAR Forge</title>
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
  `;

  const notFoundHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Experience Not Found - papAR Forge</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { margin: 0; padding: 0; background-color: #0A0A0B; color: #FFFFFF; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; text-align: center; }
          .container { max-width: 420px; width: 85%; padding: 36px 24px; background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 20px; }
          h1 { font-size: 19px; font-weight: 800; margin: 0 0 10px 0; color: #f87171; }
          p { font-size: 13px; line-height: 1.6; color: #A1A1AA; margin: 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>Published Experience Not Found</h1>
          <p>This WebAR link has not been published yet or has expired. Republish the experience from the editor to refresh this link.</p>
        </div>
      </body>
    </html>
  `;

  const servePublishedExperience = async (id: string, res: express.Response) => {
    const filePath = resolveSafeFile(paparDir, id, '.html');
    const disabledPath = resolveSafeFile(paparDir, id, '.html.disabled');
    if (!filePath || !disabledPath) {
      return res.status(400).type('text/html').send(notFoundHtml);
    }

    try {
      await fs.access(filePath);
      res.setHeader('Content-Type', 'text/html');
      return res.sendFile(filePath);
    } catch {
      try {
        await fs.access(disabledPath);
        res.setHeader('Content-Type', 'text/html');
        return res.send(pausedHtml);
      } catch {
        // Recover cleanly from SQLite if disk cache was ephemeral / restarted
        const dbRow = db
          .prepare('SELECT html, enabled FROM published_experiences WHERE id = ?')
          .get(id) as { html: string; enabled: number } | undefined;

        if (dbRow) {
          if (dbRow.enabled !== 1) {
            res.setHeader('Content-Type', 'text/html');
            return res.send(pausedHtml);
          }
          try {
            await ensureDir();
            await fs.writeFile(filePath, dbRow.html, 'utf-8');
          } catch {
            // Non-fatal if cache write fails; still serve directly from SQLite
          }
          res.setHeader('Content-Type', 'text/html');
          return res.status(200).send(dbRow.html);
        }

        res.setHeader('Content-Type', 'text/html');
        return res.status(404).send(notFoundHtml);
      }
    }
  };

  // Support shortlink route /s/:id
  app.get('/s/:id', async (req, res, next) => {
    const id = req.params.id;
    if (id.includes('.')) {
      return next();
    }
    return servePublishedExperience(id, res);
  });

  // Serve raw published html files at /papar/:id (without extension) if they exist
  app.get('/papar/:id', async (req, res, next) => {
    const id = req.params.id;
    if (id.includes('.')) {
      return next();
    }
    return servePublishedExperience(id, res);
  });
}
