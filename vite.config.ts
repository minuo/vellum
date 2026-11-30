import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import {defineConfig, type Plugin} from 'vite';

function offlineServiceWorker(): Plugin {
  let base = '/';

  return {
    name: 'vellum-offline-service-worker',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    generateBundle(_options, bundle) {
      const prefix = base.endsWith('/') ? base : `${base}/`;
      const toUrl = (file: string) => `${prefix}${file.replace(/^\//, '')}`;

      const assets = Object.keys(bundle)
        .filter((file) => file.endsWith('.js') || file.endsWith('.css'))
        .map(toUrl);

      const staticFiles = [toUrl('/site.webmanifest')];
      for (const dir of ['fonts', 'icons']) {
        const fullDir = path.resolve(import.meta.dirname, 'public', dir);
        if (!fs.existsSync(fullDir)) continue;
        for (const file of fs.readdirSync(fullDir)) {
          if (file.endsWith('.txt')) continue;
          staticFiles.push(toUrl(`/${dir}/${file}`));
        }
      }

      const precache = [prefix, toUrl('/index.html'), ...staticFiles, ...assets];
      const template = fs.readFileSync(
        path.resolve(import.meta.dirname, 'sw.template.js'),
        'utf8'
      );
      const source = template
        .replace('__PRECACHE__', JSON.stringify(precache))
        .replace('__BASE_URL__', JSON.stringify(prefix))
        .replace('__CACHE_VERSION__', Date.now().toString());

      this.emitFile({type: 'asset', fileName: 'sw.js', source});
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss(), offlineServiceWorker()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 3,
            },
            {
              name: 'markdown-vendor',
              test: /node_modules[\\/](marked|dompurify|highlight\.js)[\\/]/,
              priority: 2,
            },
            {
              name: 'icon-vendor',
              test: /node_modules[\\/]lucide-react[\\/]/,
              priority: 1,
            },
          ],
        },
      },
    },
  },
});
