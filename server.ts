import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getStorageFileResult,
  getStorageStatusResult,
  listStorageImagesResult,
  uploadStorageImageResult,
} from './server/filebrowserService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function registerStorageRoutes(app: express.Express) {
  app.get('/api/storage/status', async (req: Request, res: Response) => {
    const result = await getStorageStatusResult(
      typeof req.query.baseFolder === 'string' ? req.query.baseFolder : undefined,
    );
    res.status(result.status).json(result.body);
  });

  app.get('/api/storage/list', async (req: Request, res: Response) => {
    const result = await listStorageImagesResult(
      typeof req.query.folder === 'string' ? req.query.folder : undefined,
      typeof req.query.baseFolder === 'string' ? req.query.baseFolder : undefined,
    );
    res.status(result.status).json(result.body);
  });

  app.post('/api/storage/upload', async (req: Request, res: Response) => {
    const result = await uploadStorageImageResult(
      (req.body || {}) as {
        filename?: string;
        mimeType?: string;
        dataBase64?: string;
        folder?: string;
        baseFolder?: string;
      },
    );
    res.status(result.status).json(result.body);
  });

  app.get('/api/storage/file', async (req: Request, res: Response) => {
    const result = await getStorageFileResult(
      typeof req.query.path === 'string' ? req.query.path : undefined,
      typeof req.query.baseFolder === 'string' ? req.query.baseFolder : undefined,
    );
    if (!result.ok) {
      res.status(result.status).send(result.message);
      return;
    }
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(result.buffer);
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '20mb' }));

  registerStorageRoutes(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output tidak ditemukan.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SajiPOS server listening on port ${port}`);
  });
}

void startServer();
