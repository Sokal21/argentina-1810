import { mobileAssets } from './tools/mobileAssets';
import { packedModels } from './tools/packedModels';
import { defineConfig } from 'vitest/config';
import { claudeVoice } from './tools/claude_voice';

// The sprites live in assets/ (the Python tools write there), so that folder
// is served as the site root: assets/machi/x.png is loaded as machi/x.png.
// `base: './'` keeps the build working from any sub-path, e.g. GitHub Pages.
export default defineConfig(({ mode }) => {
  const mobile = mode === 'mobile';
  return {
    base: './',
    publicDir: 'assets',
    // modelos.html goes up with the game, to look at the models from anywhere.
    build: {
      chunkSizeWarningLimit: 2000,
      outDir: mobile ? '.tmp/mobile' : 'dist',
      copyPublicDir: !mobile,
      rollupOptions: { input: mobile ? ['index.html'] : ['index.html', 'modelos.html', 'landing.html'] },
    },
    // And by Claude, through the command-line program on this machine: /claude.
    plugins: [claudeVoice(), mobile ? mobileAssets() : packedModels()],
    // While developing, the characters one can talk to are voiced by a model
    // running on this machine: /ollama is passed on to it.
    // A tunnel's address is let in too, to try the game on a phone from anywhere; what it may reach is
    // limited in tools/claude_voice.ts.
    server: { allowedHosts: ['.trycloudflare.com'], proxy: { '/ollama': { target: 'http://127.0.0.1:11434', changeOrigin: true, rewrite: path => path.replace(/^\/ollama/, '') } } },
    test: { include: ['tests/**/*.test.ts'] },
  };
});
