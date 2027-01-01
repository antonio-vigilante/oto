// Raccoglie i contenuti del sito al momento della pubblicazione.
import sitoGrezzo from '../../contenuti/sito.json?raw';
import bibGrezza from '../../contenuti/bibliografia.bib?raw';
import { archivio } from './bib.js';
import { leggiLezione } from './lezione.js';
import { cartellaDi, rendi, rendiRisorse } from './rendi.js';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
/** Indirizzo interno, valido anche quando il sito sta in una sottocartella */
export const via = (p) => base + p;
export const risolvi = (src) => (src.startsWith('/') ? via(src) : /^(https?:|data:)/.test(src) ? src : via(`/${cartellaDi(src)}/${src}`));

export const sito = JSON.parse(sitoGrezzo);
export const bib = archivio(bibGrezza);
export const grezzi = { sito: sitoGrezzo, bib: bibGrezza };

const file = import.meta.glob('../../contenuti/lezioni/*.md', { query: '?raw', import: 'default', eager: true });
export const lezioni = Object.entries(file)
  .map(([p, s]) => ({ ...leggiLezione(s, p.split('/').pop().replace(/\.md$/, '')), sorgente: s }))
  .filter((l) => !l.bozza || import.meta.env.DEV)
  .sort((a, b) => a.ordine - b.ordine || a.titolo.localeCompare(b.titolo, 'it'))
  .map((l) => {
    const r = rendi(l.testo, { bib, risolvi, approfondimenti: l.approfondimenti });
    for (const k of r.mancanti) console.warn(`[bibliografia] «${l.id}» cita @${k}, che non è in bibliografia.bib`);
    return { ...l, ...r };
  });

/** Le pagine Info e Risorse: nei siti già in uso questi campi possono mancare */
export const info = rendi(sito.info || '', { bib, risolvi });
for (const k of info.mancanti) console.warn(`[bibliografia] la pagina Info cita @${k}, che non è in bibliografia.bib`);
export const risorse = rendiRisorse(sito.risorse || [], { bib, risolvi });

const noti = new Set(sito.percorsi.map((p) => p.id));
const sciolte = lezioni.filter((l) => !noti.has(l.percorso));
export const percorsi = [
  ...sito.percorsi,
  ...(sciolte.length ? [{ id: '', titolo: 'Altre lezioni', colore: 'giallo' }] : []),
].map((p) => ({ ...p, lezioni: p.id ? lezioni.filter((l) => l.percorso === p.id) : sciolte })).filter((p) => p.lezioni.length)
  .map((p) => ({ ...p, via: via(`/percorsi/${p.id || 'altre-lezioni'}/`) }));

/** Menu: classe → disciplina → percorsi, nell'ordine in cui compaiono in sito.json */
export const classi = [];
for (const p of percorsi) {
  const trova = (elenco, nome) => {
    let x = elenco.find((y) => y.nome === nome);
    if (!x) elenco.push((x = { nome, discipline: [], percorsi: [] }));
    return x;
  };
  trova(trova(classi, (p.classe || '').trim()).discipline, (p.disciplina || '').trim()).percorsi.push(p);
}
export const dove = (p) => [p.classe, p.disciplina].filter(Boolean).join(', ');

/** Le lezioni scelte per la home, ognuna con il suo numero nel percorso */
const inHome = new Set(sito.home || []);
export const home = percorsi
  .map((p) => ({ ...p, lezioni: p.lezioni.map((l, i) => ({ ...l, n: i + 1 })).filter((l) => inHome.has(l.id)) }))
  .filter((p) => p.lezioni.length);
