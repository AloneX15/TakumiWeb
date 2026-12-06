import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [sveltekit()],
  // Fixed port: local launcher builds expect the website at http://localhost:5173.
  // `.ngrok-free.dev` allows any ngrok tunnel (free domains change), not just one host.
  server: { port: 5173, strictPort: true, allowedHosts: ['.ngrok-free.dev', '.ngrok-free.app', '.ngrok.io'] },
  test: { include: ['src/**/*.test.ts'] },
});
