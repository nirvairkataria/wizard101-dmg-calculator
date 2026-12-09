import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// `base: './'` keeps the build portable: it works on GitHub Pages, Netlify,
// a sub-folder, or wrapped later in Tauri/Electron as a desktop app.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    environment: 'node',
  },
});
