import {defineConfig} from 'vite';
import preact from '@preact/preset-vite';
import {examplePages} from './scripts/examplePages.ts';

export default defineConfig({
  // Relative URLs: works in a folder too. netlify.toml has them start at the root, as
  // addresses like /gist/… need
  base: './',
  plugins: [preact(), examplePages()],
  // `cors`: a frame without an origin loads its scripts as if from another site
  server: {port: 8010, host: true, allowedHosts: true, cors: true},
  preview: {port: 8010, host: true, allowedHosts: true, cors: true},
  // Known up front, or the dev server reloads the page on the first "tidy"
  optimizeDeps: {
    include: [
      'elkjs/lib/elk-api.js',
      'codemirror',
      '@codemirror/lang-css',
      '@codemirror/lang-html',
      '@codemirror/lang-javascript',
      '@codemirror/lint',
      '@codemirror/autocomplete',
      '@lezer/highlight',
    ],
  },
  // Test servers run beside the one you work with
  cacheDir: `node_modules/.vite${process.env.PORT ? `-${process.env.PORT}` : ''}`,
  build: {
    target: 'es2022',
    rolldownOptions: {input: {index: 'index.html', run: 'run.html', door: 'door.html', embed: 'embed.html'}},
  },
});
