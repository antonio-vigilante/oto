import { sito, via } from '../../lib/contenuti.js';
export const GET = () => new Response(JSON.stringify({
  name: `Oto: ${sito.titolo}`, short_name: 'Oto', lang: 'it', display: 'standalone',
  start_url: via('/scrivi/'), scope: via('/'), background_color: '#ffffff', theme_color: '#14202e',
  icons: [{ src: via('/favicon.svg'), sizes: 'any', type: 'image/svg+xml' }],
}));
