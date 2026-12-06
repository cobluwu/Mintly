import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createApiV1Router } from './src/server/api';
import { ensureFreshDist } from './src/server/buildGuard';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const USE_VITE_DEV = process.env.FORCE_VITE_DEV === 'true';

async function startServer() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  // Lightweight security headers (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Generous sliding-window rate limiter on /api/v1/*
  const hitCounts = new Map<string, { count: number; resetAt: number }>();
  app.use('/api/v1', (req, res, next) => {
    const ip = req.ip || 'local';
    const now = Date.now();
    const bucket = hitCounts.get(ip);
    if (!bucket || now > bucket.resetAt) {
      hitCounts.set(ip, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > 600) {
      return res.status(429).json({ error: 'Too many requests, please pause briefly.' });
    }
    return next();
  });

  app.use('/api/v1', createApiV1Router());

  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const staticAssetExt =
    /\.(?:css|js|mjs|cjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|eot|json|webmanifest|txt|xml)$/i;

  if (!USE_VITE_DEV) {
    // Serve pre-bundled dist/ (cuts 70+ module requests to ~3 requests, avoiding proxy 429s).
    // Kick off freshness rebuild asynchronously AFTER binding PORT so startup healthchecks pass immediately.
    let buildingDist = false;
    const triggerBackgroundBuild = () => {
      if (buildingDist) return;
      buildingDist = true;
      void ensureFreshDist(__dirname, async () => {
        console.log('Mintly: building fresh dist/ bundle...');
        const { build } = await import('vite');
        await build({
          root: __dirname,
          logLevel: 'warn',
          build: {
            outDir: 'dist.next',
            emptyOutDir: true,
          },
        });
      })
        .then(({ rebuilt }) => {
          if (rebuilt) {
            console.log('Mintly: dist/ bundle rebuilt and swapped atomically.');
          }
        })
        .catch((err) => {
          console.error('Mintly: background dist build error:', err);
        })
        .finally(() => {
          buildingDist = false;
        });
    };

    const distAssetsMiddleware = express.static(path.join(distDir, 'assets'), {
      immutable: true,
      maxAge: '1y',
    });
    const distStaticMiddleware = express.static(distDir, { index: false });

    app.use('/assets', (req, res, next) => distAssetsMiddleware(req, res, next));
    app.use((req, res, next) => distStaticMiddleware(req, res, next));

    app.get('*', (req, res) => {
      if (
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/src/') ||
        req.path.startsWith('/@') ||
        req.path.startsWith('/api/') ||
        staticAssetExt.test(req.path)
      ) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(404).type('text/plain').send('Not found');
      }
      res.setHeader(
        'Cache-Control',
        'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0'
      );
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      if (!fs.existsSync(distIndex)) {
        triggerBackgroundBuild();
        return res
          .status(200)
          .type('text/html')
          .send(
            '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mintly — Preparing workspace</title><meta http-equiv="refresh" content="2"><style>:root{--font-sans:"Instrument Sans",system-ui,-apple-system,sans-serif;}</style></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:var(--font-sans);background:linear-gradient(180deg,#F9FBFA,#E2EFE6,#ECE8D0);color:#0E2B2B;"><div style="text-align:center;padding:24px;border-radius:24px;background:rgba(255,255,255,0.85);max-width:340px;"><p style="margin:0 0 8px;font-weight:600;font-size:18px;">Starting Mintly…</p><p style="margin:0;font-size:13px;opacity:0.75;">Finishing fresh bundle build, refreshing automatically.</p></div><script>setTimeout(function(){window.location.reload();},1500);</script></body></html>'
          );
      }

      return res.sendFile(distIndex, {
        etag: false,
        lastModified: false,
        cacheControl: false,
      });
    });

    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`Mintly full-stack server running on http://0.0.0.0:${PORT}`);
      const isProduction = process.env.NODE_ENV === 'production';
      if (!isProduction || !fs.existsSync(distIndex)) {
        triggerBackgroundBuild();
      }
    });

    const shutdown = (signal: string) => {
      console.log(`Mintly: received ${signal}, shutting down gracefully...`);
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(1), 10_000).unref();
    };
    process.once('SIGTERM', () => shutdown('SIGTERM'));
    process.once('SIGINT', () => shutdown('SIGINT'));
  } else {
    // Only mount Vite dev middleware cleanly without intercepting /src/assets?import as image/jpeg.
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`Mintly full-stack server running on http://0.0.0.0:${PORT}`);
    });

    const shutdown = (signal: string) => {
      console.log(`Mintly: received ${signal}, shutting down gracefully...`);
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(1), 10_000).unref();
    };
    process.once('SIGTERM', () => shutdown('SIGTERM'));
    process.once('SIGINT', () => shutdown('SIGINT'));
  }
}

startServer().catch((err) => {
  console.error('Failed to start Mintly server:', err);
  process.exit(1);
});
