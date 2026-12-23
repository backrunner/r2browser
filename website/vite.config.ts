import adapterStatic from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { svedocsPreprocess, svedocsSvelteExtensions } from 'svedocs/svelte';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { svedocs } from 'svedocs/vite';
import svedocsConfig from './svedocs.config.ts';
import { loadChannel } from './catalog.ts';

export default defineConfig({
  plugins: [
    svedocs({ config: svedocsConfig, theme: { components: { Footer: '#lib/Footer.svelte' } } }),
    tailwindcss(),
    sveltekit({
      adapter: adapterStatic(),
      extensions: [...svedocsSvelteExtensions],
      preprocess: [vitePreprocess(), svedocsPreprocess()]
    }),
    {
      name: 'release-preview',
      configureServer(server) {
        server.middlewares.use('/api/releases', async (_request, response) => {
          const [stable, beta] = await Promise.all((['stable', 'beta'] as const)
            .map(channel => loadChannel(channel).catch(() => 'unavailable')));
          response.setHeader('Content-Type', 'application/json');
          response.end(JSON.stringify({ stable, beta }));
        });
      }
    }
  ]
});
