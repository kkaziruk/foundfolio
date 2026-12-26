import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { SITE } from './src/domain';

const address: Plugin = { name: 'address', transformIndexHtml: (html) => html.replaceAll('%SITE%', SITE) };

/** Puts the script and styles inside index.html, so the demo is one file that opens anywhere. */
const singleFile: Plugin = {
  name: 'single-file',
  enforce: 'post',
  generateBundle: { order: 'post', handler(_, bundle) {
    const page = bundle['index.html'];
    if (page?.type !== 'asset') return;
    let html = String(page.source).replace(/<link rel="(icon|stylesheet|modulepreload)"[^>]*>|<script type="module"[^>]*><\/script>/g, '');
    for (const [name, file] of Object.entries(bundle)) {
      if (file.type === 'chunk') html = html.replace('</body>', () => `<script type="module">${file.code.replace(/<\/script/g, '<\\/script')}</script></body>`);
      else if (name.endsWith('.css')) html = html.replace('</head>', () => `<style>${file.source}</style></head>`);
      else continue;
      delete bundle[name];
    }
    page.source = html;
  } },
};

export default defineConfig(({ mode }) => ({
  server: { host: '0.0.0.0', port: 5000, allowedHosts: true },
  test: { include: ['tests/unit/**/*.test.ts'] },
  ...(mode === 'demo'
    ? {
        plugins: [react(), address, singleFile],
        define: { 'import.meta.env.VITE_DEMO_ONLY': '"1"' },
        publicDir: false,
        build: { outDir: 'dist-demo', assetsInlineLimit: Infinity, cssCodeSplit: false, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } },
      }
    : { plugins: [react(), address] }),
}));
