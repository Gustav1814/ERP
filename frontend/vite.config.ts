import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

function manualChunks(id: string): string | undefined {
  const normalized = id.replace(/\\/g, '/');

  if (normalized.includes('/node_modules/')) {
    if (normalized.includes('/react/') || normalized.includes('/react-dom/') || normalized.includes('/scheduler/')) {
      return 'vendor-react';
    }
    if (normalized.includes('/recharts/') || normalized.includes('/d3-')) {
      return 'vendor-charts';
    }
    if (normalized.includes('/@tsparticles/')) {
      return 'vendor-particles';
    }
    if (normalized.includes('/lucide-react/')) {
      return 'vendor-icons';
    }
    return 'vendor';
  }

  if (
    normalized.includes('/src/lib/api.ts') ||
    normalized.includes('/src/lib/portalApi.ts') ||
    normalized.includes('/src/lib/portalRoutes.ts')
  ) {
    return 'core-api';
  }

  if (normalized.includes('/src/theme')) {
    return 'core-theme';
  }

  if (
    normalized.includes('/src/components/ui.tsx') ||
    normalized.includes('/src/components/ui/magic-card') ||
    normalized.includes('/src/components/ui/animated-theme-toggler') ||
    normalized.includes('/src/components/ui/dia-text-reveal') ||
    normalized.includes('/src/components/ui/theme-ring-loader') ||
    normalized.includes('/src/components/ui/FloatingPortalMenu')
  ) {
    return 'core-ui';
  }

  if (
    normalized.includes('/src/pages/CompanyPortal') ||
    normalized.includes('/src/CompanyPortalApp') ||
    normalized.includes('/src/context/CompanyPortalContext') ||
    normalized.includes('/src/portal-main')
  ) {
    return 'page-portal';
  }

  if (normalized.includes('/src/components/order/')) {
    return 'order-detail';
  }
  if (normalized.includes('/src/pages/OrdersPage')) {
    return 'page-orders';
  }
  if (normalized.includes('/src/pages/CompaniesPage')) {
    return 'page-companies';
  }
  if (normalized.includes('/src/pages/ScheduledPage') || normalized.includes('/src/pages/SerializationPage')) {
    return 'page-workflows';
  }
  if (normalized.includes('/src/pages/InhouseServicesPage')) {
    return 'page-inhouse';
  }
  if (normalized.includes('/src/pages/')) {
    return 'page-misc';
  }

  return undefined;
}

export default defineConfig(({mode}) => {
  // Load .env from Laravel project root (parent of /frontend) so VITE_* matches php artisan + .env
  const env = loadEnv(mode, path.resolve(__dirname, '..'), '');
  const buildBase = String(env.VITE_ERP_BUILD_BASE ?? '/build/').trim();
  const normalizedBuildBase = buildBase.endsWith('/') ? buildBase : `${buildBase}/`;
  const portalDevPrefix = `${normalizedBuildBase.replace(/\/$/, '')}/client-portal`;

  const portalDevSpaPlugin = {
    name: 'portal-dev-spa-fallback',
    configureServer(server: { middlewares: { use: (fn: (req: { url?: string }, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((req, _res, next) => {
        const raw = req.url?.split('?')[0] ?? '';
        if (raw === portalDevPrefix || raw.startsWith(`${portalDevPrefix}/`)) {
          const query = req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
          req.url = `${normalizedBuildBase}portal.html${query}`;
        }
        next();
      });
    },
  };

  return {
    base: normalizedBuildBase,
    plugins: [react(), tailwindcss(), portalDevSpaPlugin],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      outDir: path.resolve(__dirname, '../public/build'),
      assetsDir: 'assets',
      emptyOutDir: true,
      rollupOptions: {
        input: {
          index: path.resolve(__dirname, 'index.html'),
          portal: path.resolve(__dirname, 'portal.html'),
        },
        output: {
          entryFileNames: 'assets/[name].[hash].js',
          chunkFileNames: 'assets/[name].[hash].js',
          assetFileNames: (assetInfo) => {
            if (assetInfo.name?.endsWith('.css')) {
              return 'assets/[name].[hash][extname]';
            }
            return 'assets/[name].[hash][extname]';
          },
          manualChunks,
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Default matches `php artisan serve` (port 8000). Override with VITE_ERP_PROXY_TARGET only if needed.
      proxy: {
        // SPA may be opened under `base` (`/build/`); api.ts tries `/build/api/...` first — proxy that too.
        '/build/api': {
          target: env.VITE_ERP_PROXY_TARGET || 'http://127.0.0.1:8000',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/build/, ''),
        },
        '/api': {
          target: env.VITE_ERP_PROXY_TARGET || 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
      },
    },
  };
});
