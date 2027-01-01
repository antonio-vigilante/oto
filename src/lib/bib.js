// Bibliografia: legge e scrive BibTeX e compone le voci secondo l'uso italiano
// (titolo in corsivo, editore, città anno).

const ACCENTI = { '`': '\u0300', "'": '\u0301', '^': '\u0302', '~': '\u0303', '"': '\u0308', c: '\u0327', v: '\u030C', '=': '\u0304', '.': '\u0307' };

export const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function decodifica(s) {
  return s
    .replace(/\\([`'^~"=.])\s*\{?\\?([A-Za-z])\}?/g, (_, a, l) => (l + ACCENTI[a]).normalize('NFC'))
    .replace(/\\([cv])\s*\{([A-Za-z])\}/g, (_, a, l) => (l + ACCENTI[a]).normalize('NFC'))
    .replace(/\\([&%$#_])/g, '$1')
    .replace(/---/g, '—')
    .replace(/--/g, '–')
    .replace(/~/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const pulisci = (s = '') => decodifica(s).replace(/[{}]/g, '');

/** Restituisce le voci con la loro posizione nel testo, così l'editor può riscriverle una per una. */
export function leggiBib(testo = '') {
  const voci = [];
  const re = /@(\w+)\s*\{\s*([^,\s{}]+)\s*,/g;
  let m;
  while ((m = re.exec(testo))) {
    const tipo = m[1].toLowerCase();
    if (['comment', 'string', 'preamble'].includes(tipo)) continue;
    let i = re.lastIndex;
    const campi = {};
    while (i < testo.length) {
      while (/[\s,]/.test(testo[i] || '')) i++;
      if (testo[i] === '}' || i >= testo.length) break;
      const nome = /^([\w-]+)\s*=\s*/.exec(testo.slice(i, i + 200));
      if (!nome) break;
      i += nome[0].length;
      let valore = '';
      if (testo[i] === '{') {
        let liv = 0;
        const da = i + 1;
        for (; i < testo.length; i++) {
          if (testo[i] === '{') liv++;
          else if (testo[i] === '}' && --liv === 0) break;
        }
        valore = testo.slice(da, i++);
      } else if (testo[i] === '"') {
        const da = ++i;
        let liv = 0;
        for (; i < testo.length; i++) {
          if (testo[i] === '{') liv++;
          else if (testo[i] === '}') liv--;
          else if (testo[i] === '"' && liv === 0 && testo[i - 1] !== '\\') break;
        }
        valore = testo.slice(da, i++);
      } else {
        const v = /^[^,}\s]*/.exec(testo.slice(i));
        valore = v[0];
        i += valore.length;
      }
      campi[nome[1].toLowerCase()] = valore.trim();
    }
    const fine = testo[i] === '}' ? i + 1 : i;
    voci.push({ tipo, chiave: m[2], campi, inizio: m.index, fine });
    re.lastIndex = fine;
  }
  return voci;
}

export function scriviVoce({ tipo, chiave, campi }) {
  const righe = Object.entries(campi)
    .filter(([, v]) => v && String(v).trim())
    .map(([k, v]) => `  ${k} = {${String(v).trim()}}`);
  return `@${tipo}{${chiave},\n${righe.join(',\n')}\n}`;
}

/** "Dewey, John and {Movimento di cooperazione educativa}" → elenco di persone */
export function persone(s = '') {
  if (!s.trim()) return [];
  return s.split(/\s+and\s+/).map((p) => {
    p = p.trim();
    if (/^\{.*\}$/.test(p)) return { cognome: pulisci(p), nome: '' };
    p = pulisci(p);
    if (p.includes(',')) {
      const [cognome, ...n] = p.split(',');
      return { cognome: cognome.trim(), nome: n.join(' ').trim() };
    }
    const parti = p.split(' ');
    return parti.length === 1
      ? { cognome: p, nome: '' }
      : { cognome: parti.at(-1), nome: parti.slice(0, -1).join(' ') };
  });
}

const iniziali = (n) =>
  n.split(/\s+/).filter(Boolean).map((x) => x.split('-').map((y) => (y.endsWith('.') ? y : y[0] + '.')).join('-')).join(' ');
const elenca = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} e ${a.at(-1)}`);

const annoDi = (c) => pulisci(c.year || (c.date || '').slice(0, 4)) || 's.d.';

/** Costruisce l'archivio: chiave → voce pronta per citazioni ed elenchi. */
export function archivio(testo) {
  const voci = leggiBib(testo).map((v) => {
    const autori = persone(v.campi.author);
    const curatori = persone(v.campi.editor);
    const chi = autori.length ? autori : curatori;
    const breve = chi.length
      ? chi.length > 2 ? `${chi[0].cognome} et al.` : elenca(chi.map((p) => p.cognome))
      : pulisci(v.campi.title || v.chiave);
    return { ...v, autori, curatori, chi, breve, anno: annoDi(v.campi), titolo: pulisci(v.campi.title) };
  });
  const ordina = (v) => `${v.chi.map((p) => p.cognome).join(' ') || v.titolo} ${v.anno} ${v.titolo}`;
  voci.sort((a, b) => ordina(a).localeCompare(ordina(b), 'it', { sensitivity: 'base' }));
  // Stesso autore e stesso anno: 1971a, 1971b
  const gruppi = Map.groupBy ? Map.groupBy(voci, (v) => v.breve + v.anno) : raggruppa(voci);
  for (const g of gruppi.values()) if (g.length > 1) g.forEach((v, i) => (v.anno += String.fromCharCode(97 + i)));
  return new Map(voci.map((v) => [v.chiave, v]));
}
function raggruppa(voci) {
  const m = new Map();
  for (const v of voci) m.set(v.breve + v.anno, [...(m.get(v.breve + v.anno) || []), v]);
  return m;
}

const link = (u) => `<a href="${esc(u)}" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`;

/** Voce bibliografica completa, in HTML. */
export function formatta(v) {
  const c = v.campi;
  const t = (k) => esc(pulisci(c[k] || ''));
  const nomi = (a) => a.map((p) => esc(p.nome ? `${p.cognome} ${iniziali(p.nome)}` : p.cognome)).join(', ');
  const corsivo = (s) => `<cite>${s}</cite>`;
  const pezzi = [];
  if (v.autori.length) pezzi.push(nomi(v.autori));
  else if (v.curatori.length) pezzi.push(`${nomi(v.curatori)} (a cura di)`);
  let titolo = esc(v.titolo);
  if (c.subtitle) titolo += `. ${t('subtitle')}`;
  pezzi.push(corsivo(titolo));
  const curatela = v.autori.length && v.curatori.length
    ? `a cura di ${elenca(v.curatori.map((p) => esc(p.nome ? `${iniziali(p.nome)} ${p.cognome}` : p.cognome)))}` : '';
  const rivista = t('journal') || t('journaltitle');
  const luogo = t('address') || t('location');
  const anno = esc(v.anno);
  const editoreCitta = [t('publisher') || t('institution') || t('school'), [luogo, anno].filter(Boolean).join(' ')].filter(Boolean);
  if (rivista) {
    pezzi.push(`in «${rivista}»`);
    if (c.volume) pezzi.push(`vol. ${t('volume')}`);
    if (c.number || c.issue) pezzi.push(`n. ${t('number') || t('issue')}`);
    pezzi.push(anno);
  } else if (c.booktitle) {
    pezzi.push(`in ${curatela ? curatela + ', ' : ''}${corsivo(t('booktitle'))}`, ...editoreCitta);
  } else {
    if (curatela) pezzi.push(curatela);
    if (c.translator) pezzi.push(`trad. di ${elenca(persone(c.translator).map((p) => esc(p.nome ? `${iniziali(p.nome)} ${p.cognome}` : p.cognome)))}`);
    pezzi.push(...editoreCitta);
  }
  if (c.pages) pezzi.push(`${/[–-]/.test(c.pages) ? 'pp.' : 'p.'} ${t('pages').replace(/-/g, '–')}`);
  let s = pezzi.join(', ');
  if (c.origyear || c.origdate) s += ` (ed. or. ${t('origyear') || t('origdate')})`;
  if (!s.endsWith('.')) s += '.';
  if (c.note) s += ` ${t('note')}.`;
  if (c.doi) s += ` ${link('https://doi.org/' + c.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, ''))}`;
  else if (/^https?:\/\//.test(c.url || '')) s += ` ${link(c.url)}`;
  return s;
}

/** Firma per esteso sotto una citazione: Nome Cognome, Titolo, anno */
export function firma(v) {
  const nomi = elenca(v.chi.map((p) => esc([p.nome, p.cognome].filter(Boolean).join(' '))));
  return `${nomi ? nomi + ', ' : ''}<cite>${esc(v.titolo)}</cite>`;
}

export function proponiChiave({ author = '', editor = '', year = '', title = '' }, esistenti = new Set()) {
  const piano = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const base = piano(persone(author || editor)[0]?.cognome || title.split(' ')[0] || 'voce') + piano(year);
  let k = base;
  for (let i = 98; esistenti.has(k); i++) k = base + String.fromCharCode(i);
  return k;
}
