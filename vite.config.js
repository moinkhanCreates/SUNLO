import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function serveOrtPublicMjs() {
  return {
    name: 'serve-ort-public-mjs',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0];
        if (!cleanUrl.startsWith('/ort/') || !cleanUrl.endsWith('.mjs')) {
          return next();
        }
        const filePath = path.resolve(process.cwd(), 'public', 'ort', path.basename(cleanUrl));
        if (!fs.existsSync(filePath)) {
          return next();
        }
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        fs.createReadStream(filePath).pipe(res);
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), serveOrtPublicMjs()],
  worker: {
    format: 'es'
  },
  server: {
    host: true,
    port: 5173
  },
  optimizeDeps: {
    exclude: ['@huggingface/transformers']
  }
});
