import { defineConfig } from 'astro/config';

// SITE e BASE servono solo per GitHub Pages: li imposta da sé il flusso in .github/workflows
export default defineConfig({
  site: process.env.SITE || undefined,
  base: process.env.BASE || '/',
  output: 'static',
  devToolbar: { enabled: false },
});
