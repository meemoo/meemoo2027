import {readFileSync} from 'node:fs';
import {defineConfig} from 'vite';
import preact from '@preact/preset-vite';

const elk = JSON.parse(readFileSync(new URL('node_modules/elkjs/package.json', import.meta.url), 'utf8'));

export default defineConfig({
  define: {__ELK_VERSION__: JSON.stringify(elk.version)},
  // Relative URLs: works at app.meemoo.org, on a branch preview, or in a folder
  base: './',
  plugins: [preact()],
  // `cors`: a frame without an origin loads its scripts as if from another site
  server: {port: 8010, host: true, allowedHosts: true, cors: true},
  preview: {port: 8010, host: true, allowedHosts: true, cors: true},
  // Known up front, or the dev server reloads the page on the first "tidy"
  optimizeDeps: {
    include: [
      'elkjs/lib/elk-api.js',
      'codemirror',
      '@codemirror/lang-html',
      '@codemirror/lang-javascript',
      '@codemirror/lint',
      '@codemirror/autocomplete',
      '@lezer/highlight',
    ],
  },
  // Test servers run beside the one you work with
  cacheDir: `node_modules/.vite${process.env.PORT ? `-${process.env.PORT}` : ''}`,
  build: {target: 'es2022', rolldownOptions: {input: {index: 'index.html', run: 'run.html'}}},
});
