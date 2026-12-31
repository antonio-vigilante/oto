import { defineConfig } from 'astro/config';

// SITE è l'indirizzo del sito; BASE serve solo se il sito sta in una sottocartella
export default defineConfig({
  site: process.env.SITE || undefined,
  base: process.env.BASE || '/',
  output: 'static',
  devToolbar: { enabled: false },
});
