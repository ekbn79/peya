import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// MobiPeya Community Space. The screens live in apps/web/src (shared with MobiPeya);
// this app has its own entry, name, icon, web address (<site>/community/) and APK.
// VITE_BASE is "/peya/community/" on GitHub Pages, "./" in the APK and "/" everywhere else.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  define: { 'import.meta.env.VITE_APP': JSON.stringify('community') },
  build: { target: 'es2022' },
});
