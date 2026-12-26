import {fileURLToPath} from 'node:url';
import {defineConfig, mergeConfig} from 'vite';
import base from '../vite.config.mjs';

// One script and one stylesheet, for scripts/widget.ts to put into one file
export default defineConfig((env) => {
  const config = mergeConfig(typeof base === 'function' ? base(env) : base, {
    root: fileURLToPath(new URL('..', import.meta.url)),
    mode: 'widget',
    logLevel: 'warn',
    build: {
      outDir: 'dist-widget',
      emptyOutDir: true,
      copyPublicDir: false,
      cssCodeSplit: false,
      assetsInlineLimit: Infinity,
      rolldownOptions: {
        output: {codeSplitting: false, entryFileNames: 'widget.js', assetFileNames: 'widget[extname]'},
      },
    },
  });
  // Instead of the site's pages: merging would add it to them
  config.build.rolldownOptions.input = fileURLToPath(new URL('main.tsx', import.meta.url));
  return config;
});
