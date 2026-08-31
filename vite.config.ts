import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 8731 },
  build: { target: 'es2022' },
});
