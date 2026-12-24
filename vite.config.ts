import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The game needs nothing but its own files, so the published page forbids
// everything else: no third-party scripts, requests, frames or form posts.
// `data:` and `blob:` images are the sprites generated at runtime.
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Added to the build only: the dev server relies on inline scripts and a websocket. */
const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY }, injectTo: 'head-prepend' },
  ],
};

export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy],
  // Relative asset paths, so the build works under any GitHub Pages address
  // (user.github.io/repository/) without knowing the repository name.
  base: './',
  // Development and preview servers are reachable from this computer only.
  server: { host: 'localhost', port: 5173 },
  preview: { host: 'localhost' },
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        // The engine rarely changes, so browsers can keep it cached between releases.
        manualChunks: (id: string) => (id.includes('node_modules/phaser') ? 'phaser' : undefined),
      },
    },
  },
});
