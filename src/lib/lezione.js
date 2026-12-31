// Lettura e scrittura del file di una lezione: intestazione YAML + testo.
import { parse, stringify } from 'yaml';

export const COLORI = {
  giallo: 'Giallo', verde: 'Verde', azzurro: 'Azzurro', rosa: 'Rosa', arancio: 'Arancio', lilla: 'Lilla',
};

export function leggiLezione(sorgente, id = '') {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(sorgente);
  let d = {};
  if (m) {
    try { d = parse(m[1]) || {}; }
    catch (e) { throw new Error(`L'intestazione della lezione «${id}» non si legge: ${e.message}`); }
  }
  const { titolo, percorso, ordine, data, sommario, obiettivi, approfondimenti, bozza, ...altro } = d;
  return {
    id,
    titolo: String(titolo ?? id),
    percorso: String(percorso ?? ''),
    ordine: Number(ordine) || 0,
    data: data ? String(data instanceof Date ? data.toISOString().slice(0, 10) : data) : '',
    sommario: String(sommario ?? ''),
    obiettivi: (Array.isArray(obiettivi) ? obiettivi : obiettivi ? [obiettivi] : []).map(String),
    approfondimenti: (Array.isArray(approfondimenti) ? approfondimenti : []).filter((a) => a && typeof a === 'object')
      .map((a) => (a.opera ? { opera: String(a.opera), nota: String(a.nota ?? '') } : { titolo: String(a.titolo ?? ''), url: String(a.url ?? ''), nota: String(a.nota ?? '') })),
    bozza: bozza === true,
    altro,
    testo: (m ? m[2] : sorgente).replace(/\r\n/g, '\n').replace(/^\n+/, ''),
  };
}

export function scriviLezione(l) {
  const d = { titolo: l.titolo, percorso: l.percorso, ordine: l.ordine };
  if (l.data) d.data = l.data;
  if (l.sommario) d.sommario = l.sommario;
  if (l.obiettivi?.length) d.obiettivi = l.obiettivi;
  if (l.approfondimenti?.length)
    d.approfondimenti = l.approfondimenti.map((a) => Object.fromEntries(Object.entries(a).filter(([, v]) => v)));
  if (l.bozza) d.bozza = true;
  return `---\n${stringify({ ...d, ...l.altro }, { lineWidth: 0 })}---\n\n${l.testo.trim()}\n`;
}
