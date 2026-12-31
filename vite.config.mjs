import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { getDefaultDevServerUrl } = require('./scripts/capacitor-env.js');
const { capacitorSkipNativeHmrReload } = require('./scripts/vite-skip-native-hmr-reload.js');

const devHost = (() => {
  try {
    return new URL(getDefaultDevServerUrl()).hostname;
  } catch {
    return '';
  }
})();

export default defineConfig({
  define: {
    'process.env.VITE_ANALYTICS_URL': JSON.stringify(process.env.VITE_ANALYTICS_URL || ''),
  },
  plugins: [react(), tailwindcss(), capacitorSkipNativeHmrReload()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    host: true,
    port: 3000,
    strictPort: true,
    allowedHosts: ['localhost', 'developers.localhost', '.thedailyscore.site'],
    hmr: devHost && devHost !== 'localhost' ? { host: devHost } : undefined,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            const host = req.headers.host;
            if (!host) return;
            proxyReq.setHeader('X-Forwarded-Host', host);
            proxyReq.setHeader('X-Forwarded-Proto', 'http');
            const port = host.includes(':') ? host.split(':').pop() : '80';
            proxyReq.setHeader('X-Forwarded-Port', port);
          });
        },
      },
      '/uploads': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  build: {
    outDir: 'build',
  },
});
