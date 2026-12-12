import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// VITE_BASE is "/peya/" on GitHub Pages and "/" everywhere else.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  build: { target: 'es2022' },
});
