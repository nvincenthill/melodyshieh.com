import { defineConfig } from 'astro/config';
import compression from 'compression';

export default defineConfig({
  site: 'https://melodyshieh.com',
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'always' },
  vite: {
    server: { watch: { ignored: ['**/.audit/**', '**/review/**'] } },
    plugins: [{
      name: 'compress-dev-responses',
      apply: 'serve',
      enforce: 'post',
      configureServer(server) {
        server.middlewares.use(compression());
      },
      // Skip the large inline source map for Vite's own hot-reload client.
      // Keep full debugging support for the site's scripts.
      transform(code, id) {
        if (id.endsWith('/vite/dist/client/client.mjs')) return { code, map: { mappings: '' } };
      },
    }],
  },
});
