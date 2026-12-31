// I testi pubblicati, per la palestra del sito di presentazione, dove l'editor non si collega a GitHub. Le bozze restano fuori.
import { grezzi, lezioni } from '../lib/contenuti.js';
export const GET = () =>
  new Response(JSON.stringify({ sito: grezzi.sito, bib: grezzi.bib, lezioni: lezioni.filter((l) => !l.bozza).map((l) => ({ id: l.id, testo: l.sorgente })) }));
