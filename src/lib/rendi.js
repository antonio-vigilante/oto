// Trasforma una lezione scritta in Markdown nell'HTML del sito.
// Lo stesso modulo lavora in pubblicazione e nell'anteprima dell'editor.
import MarkdownIt from 'markdown-it';
import evidenzia from 'markdown-it-mark';
import note from 'markdown-it-footnote';
import contenitore from 'markdown-it-container';
import { esc, firma, formatta } from './bib.js';
import { formula, formule } from './formule.js';
import { mappaMentale, mappaConcettuale } from './mappe.js';

export const slug = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'sezione';

/** I file caricati dall'editor si richiamano con il solo nome: la cartella dipende dal tipo */
export const cartellaDi = (nome) => (/\.pdf$/i.test(nome) ? 'documenti' : 'immagini');
const DOCUMENTO = /^[\w.-]+\.pdf$/i;

// Testo breve dentro un blocco: senza ripetere le note a piè di pagina
const riga = (md, s, env) => md.renderInline(s, { ...env, footnotes: undefined });

const CHIAVE = '[\\p{L}\\d_](?:[\\p{L}\\d_:./+-]*[\\p{L}\\d_])?';
const RIF = new RegExp(`^@(${CHIAVE})`, 'u');
const VOCE = new RegExp(`^(.*?)(-?)@(${CHIAVE})(?:\\s*,\\s*(.+))?$`, 'u');

export function youtube(url) {
  try {
    const u = new URL(url);
    const h = u.hostname.replace(/^(www|m|music)\./, '');
    let id = null;
    if (h === 'youtu.be') id = u.pathname.slice(1);
    else if (h === 'youtube.com' || h === 'youtube-nocookie.com')
      id = u.searchParams.get('v') || /^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname)?.[1];
    if (!/^[\w-]{11}$/.test(id || '')) return null;
    const t = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(u.searchParams.get('t') || u.searchParams.get('start') || '');
    return { id, da: t ? (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) : 0 };
  } catch { return null; }
}

/* ---------- Citazioni con @ ---------- */
function citazioni(md) {
  const cita = (env, chiave) => {
    const v = env.bib?.get(chiave);
    if (v) env.citati.add(chiave);
    else env.mancanti.add(chiave);
    return v;
  };
  const ancora = (chiave, testo) => `<a class="rif" href="#rif-${esc(chiave)}" data-rif="${esc(chiave)}">${testo}</a>`;
  const manca = (chiave) => `<span class="rif-manca" title="Voce assente dalla bibliografia">@${esc(chiave)}</span>`;

  md.inline.ruler.before('link', 'cita_gruppo', (st, silent) => {
    if (st.src[st.pos] !== '[') return false;
    const m = /^\[([^\[\]]*@[^\[\]]*)\](?![(\[])/.exec(st.src.slice(st.pos));
    if (!m) return false;
    const voci = m[1].split(';').map((x) => VOCE.exec(x.trim()));
    if (voci.some((v) => !v)) return false;
    if (!silent) st.push('cita', '', 0).meta = { voci: voci.map(([, prima, meno, chiave, dove]) => ({ prima, meno: !!meno, chiave, dove })), gruppo: true };
    st.pos += m[0].length;
    return true;
  });
  md.inline.ruler.before('link', 'cita', (st, silent) => {
    if (st.src[st.pos] !== '@' || (st.pos && /[\p{L}\d_/.]/u.test(st.src[st.pos - 1]))) return false;
    const m = RIF.exec(st.src.slice(st.pos));
    if (!m) return false;
    let lungo = m[0].length;
    const dove = /^\s*\[([^\[\]@]+)\](?!\()/.exec(st.src.slice(st.pos + lungo));
    if (dove) lungo += dove[0].length;
    if (!silent) st.push('cita', '', 0).meta = { voci: [{ chiave: m[1], dove: dove?.[1] }] };
    st.pos += lungo;
    return true;
  });
  md.renderer.rules.cita = (tokens, i, _o, env) => {
    const { voci, gruppo } = tokens[i].meta;
    if (env.firma)
      return voci.map(({ chiave, dove }) => {
        const v = cita(env, chiave);
        return v ? ancora(chiave, firma(v)) + (dove ? `, ${esc(dove)}` : '') : manca(chiave);
      }).join('; ');
    if (!gruppo) {
      const { chiave, dove } = voci[0];
      const v = cita(env, chiave);
      return v ? ancora(chiave, `${esc(v.breve)} ${esc(v.anno)}`) + (dove ? `, ${esc(dove)}` : '') : manca(chiave);
    }
    return `(${voci.map(({ prima, meno, chiave, dove }) => {
      const v = cita(env, chiave);
      return esc(prima) + (v ? ancora(chiave, `${meno ? '' : esc(v.breve) + ' '}${esc(v.anno)}`) : manca(chiave)) + (dove ? `, ${esc(dove)}` : '');
    }).join('; ')})`;
  };
}

/* ---------- Video, figure, firma delle citazioni ---------- */
function blocchi(md) {
  // "— @dewey1927, p. 12" in coda a una citazione diventa la sua firma
  md.core.ruler.after('block', 'firma', (st) => {
    const t = st.tokens;
    const pila = [];
    for (let i = 0; i < t.length; i++) {
      if (t[i].type === 'blockquote_open') pila.push(t[i]);
      if (t[i].type !== 'blockquote_close') continue;
      const apre = pila.pop();
      const testo = t[i - 2];
      if (t[i - 1]?.type !== 'paragraph_close' || testo?.type !== 'inline') continue;
      const righe = testo.content.split('\n');
      const m = /^(?:—|–|--)\s*(.+)$/.exec(righe.at(-1));
      if (!m) continue;
      t[i].meta = { firma: m[1] };
      apre.meta = { firma: true };
      righe.pop();
      testo.content = righe.join('\n');
      if (!testo.content.trim()) { t.splice(i - 3, 3); i -= 3; }
    }
  });
  md.renderer.rules.blockquote_open = () => '<figure class="citazione"><blockquote>';
  md.renderer.rules.blockquote_close = (t, i, _o, env) => {
    let f = '';
    if (t[i].meta?.firma) {
      f = `<figcaption>${riga(md, t[i].meta.firma, { ...env, firma: true })}</figcaption>`;
    }
    return `</blockquote>${f}</figure>\n`;
  };

  md.core.ruler.push('media', (st) => {
    const t = st.tokens;
    for (let i = 0; i + 2 < t.length; i++) {
      if (t[i].type !== 'paragraph_open' || t[i + 1].type !== 'inline') continue;
      const m = /^(?:\[([^\]]*)\]\()?(https?:\/\/[^\s)]+)\)?$/.exec(t[i + 1].content.trim());
      const v = m && youtube(m[2]);
      if (v) {
        const k = new st.Token('video', '', 0);
        k.meta = { ...v, titolo: m[1] || '' };
        t.splice(i, 3, k);
      } else if (t[i + 1].children.length === 1 && t[i + 1].children[0].type === 'image') {
        const k = new st.Token('figura', '', 0);
        k.meta = { img: t[i + 1].children[0] };
        t.splice(i, 3, k);
      }
    }
  });
  md.renderer.rules.video = (t, i) => {
    const { id, da, titolo } = t[i].meta;
    return `<figure class="video" data-video="${id}" data-da="${da}" data-titolo="${esc(titolo || 'Video da YouTube')}"><a href="https://www.youtube.com/watch?v=${id}${da ? `&amp;t=${da}s` : ''}" rel="noopener"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 11.5v25L37 24z"/></svg><strong>${esc(titolo || 'Guarda il video')}</strong><small>Si apre qui, da YouTube</small></a></figure>\n`;
  };
  const immagine = (k, env) => {
    const src = env.risolvi(k.attrGet('src') || '');
    return `<img src="${esc(src)}" alt="${esc(k.content)}" loading="lazy">`;
  };
  md.renderer.rules.image = (t, i, _o, env) => immagine(t[i], env);
  md.renderer.rules.figura = (t, i, _o, env) => {
    const k = t[i].meta.img;
    const did = k.attrGet('title');
    return `<figure class="immagine"><button type="button" class="ingrandibile" aria-label="Ingrandisci l'immagine">${immagine(k, env)}</button>${did ? `<figcaption>${riga(md, did, env)}</figcaption>` : ''}</figure>\n`;
  };
  // si apre in un'altra scheda: chi è a metà lezione, o nell'editor, non perde il punto
  md.renderer.rules.link_open = (t, i, o, env, self) => {
    const href = t[i].attrGet('href') || '';
    if (DOCUMENTO.test(href)) for (const [k, v] of Object.entries({ href: env.risolvi(href), class: 'documento', target: '_blank', rel: 'noopener' })) t[i].attrSet(k, v);
    return self.renderToken(t, i, o);
  };
  md.renderer.rules.table_open = () => '<div class="scorri" tabindex="0"><table>\n';
  md.renderer.rules.table_close = () => '</table></div>\n';

  md.renderer.rules.heading_open = (t, i, _o, env) => {
    const testo = t[i + 1].children.filter((c) => ['text', 'code_inline', 'formula'].includes(c.type)).map((c) => c.content).join('');
    let id = slug(testo);
    for (let n = 2; env.ancore.has(id); n++) id = `${slug(testo)}-${n}`;
    env.ancore.add(id);
    if (t[i].tag === 'h2') env.indice.push({ id, testo, html: t[i + 1].children.map((c) => (c.type === 'formula' ? formula(c.content).html : ['text', 'code_inline'].includes(c.type) ? esc(c.content) : '')).join('') });
    return `<${t[i].tag} id="${id}">`;
  };
}

/* ---------- Riquadri ---------- */
const RIQUADRI = { concetto: 'Concetto chiave', attivita: 'Attività', casa: 'A casa', classe: 'In classe' };
function riquadri(md) {
  for (const [nome, etichetta] of Object.entries(RIQUADRI)) {
    const re = new RegExp(`^${nome === 'attivita' ? 'attivit[aà]' : nome}(?:\\s+(.*))?$`, 'i');
    md.use(contenitore, nome, {
      validate: (p) => re.test(p.trim()),
      render: (t, i) => {
        if (t[i].nesting < 0) return '</aside>\n';
        const titolo = re.exec(t[i].info.trim())?.[1];
        return `<aside class="riquadro ${nome}"><p class="etichetta">${etichetta}</p>${titolo ? `<p class="titolo">${md.utils.escapeHtml(titolo)}</p>` : ''}\n`;
      },
    });
  }
}

/* ---------- Testi da leggere: prosa o versi, numerati, con le note subito sotto ---------- */
const TESTI = ['testo', 'versi'];
function testi(md) {
  for (const nome of TESTI) {
    const re = new RegExp(`^${nome}(?:\\s+(.*))?$`, 'i');
    md.use(contenitore, nome, {
      validate: (p) => re.test(p.trim()),
      render: (t, i) => {
        if (t[i].nesting < 0) return '</section>\n';
        const titolo = re.exec(t[i].info.trim())?.[1];
        return `<section class="testo ${nome}"><p class="etichetta">Testo</p>${titolo ? `<p class="titolo">${md.utils.escapeHtml(titolo)}</p>` : ''}\n`;
      },
    });
  }
  const dentro = (k) => TESTI.find((n) => k.type === `container_${n}_open`);
  const fine = (t, i) => t.findIndex((k, j) => j > i && k.type === t[i].type.replace('_open', '_close') && k.level === t[i].level);

  // si numerano i paragrafi o, ogni cinque, i versi: le righe cambiano con la larghezza dello schermo
  md.core.ruler.after('firma', 'numeri', (st) => {
    const t = st.tokens;
    for (let i = 0; i < t.length; i++) {
      const tipo = dentro(t[i]);
      if (!tipo) continue;
      const capi = [];
      let livello = null;
      for (let j = i + 1; j < fine(t, i); j++) {
        if (t[j].type === 'blockquote_open') livello ??= t[j].level;
        else if (t[j].type === 'blockquote_close' && t[j].level === livello) livello = null;
        else if (livello !== null && t[j].type === 'paragraph_open' && t[j].level === livello + 1) capi.push(t[j]);
      }
      if (tipo === 'testo') { if (capi.length > 1) capi.forEach((p, n) => p.attrSet('data-n', n + 1)); continue; }
      let n = 0;
      for (const p of capi) {
        const k = t.indexOf(p) + 1;
        t.splice(k, 1, ...t[k].content.split('\n').flatMap((verso) => {
          const apre = new st.Token('verso_open', 'span', 1), testo = new st.Token('inline', '', 0), chiude = new st.Token('verso_close', 'span', -1);
          apre.attrSet('class', 'verso');
          if (++n % 5 === 0) apre.attrSet('data-n', n);
          Object.assign(testo, { content: verso.trim(), children: [], level: t[k].level, map: t[k].map });
          return [apre, testo, chiude];
        }));
      }
    }
  });

  // le note di un testo stanno sotto il testo, non in fondo alla lezione
  md.core.ruler.after('footnote_tail', 'note_vicine', (st) => {
    const t = st.tokens;
    const b = t.findIndex((k) => k.type === 'footnote_block_open');
    if (b < 0) return;
    const voci = new Map();
    for (let i = b + 1, da = i; i < t.length; i++) {
      if (t[i].type === 'footnote_open') da = i;
      if (t[i].type === 'footnote_close') voci.set(t[da].meta.id, t.slice(da, i + 1));
    }
    const tutte = voci.size, esce = [];
    for (let i = 0; i < b; i++) {
      esce.push(t[i]);
      if (!dentro(t[i])) continue;
      const f = fine(t, i), sue = [];
      for (const k of t.slice(i + 1, f)) {
        esce.push(k);
        for (const c of k.children || []) if (c.type === 'footnote_ref' && voci.has(c.meta.id)) { sue.push(...voci.get(c.meta.id)); voci.delete(c.meta.id); }
      }
      if (sue.length) esce.push(new st.Token('glosse_open', '', 1), ...sue, new st.Token('glosse_close', '', -1));
      i = f - 1;
    }
    if (voci.size === tutte) return;
    if (voci.size) esce.push(t[b], ...[...voci.values()].flat(), t.at(-1));
    // gli elenchi ora sono più d'uno: ogni nota tiene il numero che ha nel testo
    for (const k of esce) if (k.type === 'footnote_open') k.attrSet('value', k.meta.id + 1);
    st.tokens = esce;
  });
  md.renderer.rules.glosse_open = () => '<section class="glosse"><p class="etichetta">Note</p><ol>\n';
  md.renderer.rules.glosse_close = () => '</ol></section>\n';
}

/* ---------- Test di autovalutazione ---------- */
export function leggiTest(testo) {
  const domande = [];
  let campo = null;
  for (const riga of testo.split('\n')) {
    const m = /^\s*([?+\-!])\s+(.*)$/.exec(riga);
    const d = domande.at(-1);
    if (m?.[1] === '?') domande.push({ testo: m[2], opzioni: [], spiegazione: '' }), (campo = 'testo');
    else if (!d) continue;
    else if (m && (m[1] === '+' || m[1] === '-')) d.opzioni.push({ testo: m[2], giusta: m[1] === '+' }), (campo = 'opzione');
    else if (m) (d.spiegazione += (d.spiegazione ? '\n' : '') + m[2]), (campo = 'spiegazione');
    else if (riga.trim()) {
      if (campo === 'opzione') d.opzioni.at(-1).testo += ' ' + riga.trim();
      else d[campo] += ' ' + riga.trim();
    }
  }
  return domande;
}

function test(testo, titolo, env, md) {
  const domande = leggiTest(testo);
  if (!domande.length) return '<p class="avviso">Il test è vuoto: ogni domanda comincia con «? ».</p>';
  const n = ++env.nTest;
  const corpo = domande.map((d, i) => {
    const nome = `t${n}-${i}`;
    const giuste = d.opzioni.filter((o) => o.giusta).length;
    const spiega = d.spiegazione ? `<div class="spiegazione" hidden>${d.spiegazione.split('\n').map((s) => `<p>${riga(md, s, env)}</p>`).join('')}</div>` : '';
    const testa = `<legend><span class="num">${i + 1}</span> <span>${riga(md, d.testo, env)}</span></legend>`;
    if (!d.opzioni.length)
      return `<fieldset class="domanda aperta">${testa}<textarea rows="3" aria-label="La tua risposta" placeholder="Scrivi la tua risposta"></textarea>${spiega && `<button type="button" class="controlla">Confronta la risposta</button>${spiega}`}</fieldset>`;
    const avviso = giuste ? '' : '<p class="avviso">Nessuna risposta segnata come giusta con «+».</p>';
    const tipo = giuste > 1 ? 'checkbox' : 'radio';
    return `<fieldset class="domanda" data-giuste="${d.opzioni.map((o) => (o.giusta ? 1 : 0)).join('')}">${testa}${avviso}${giuste > 1 ? '<p class="nota">Più risposte sono giuste.</p>' : ''}${d.opzioni.map((o) => `<label><input type="${tipo}" name="${nome}"><span>${riga(md, o.testo, env)}</span></label>`).join('')}<button type="button" class="controlla" disabled>Controlla</button><p class="esito" role="status"></p>${spiega}</fieldset>`;
  }).join('');
  return `<form class="test" data-test="${n}"><p class="titolo">${esc(titolo || 'Mettiti alla prova')}</p>${corpo}<p class="risultato" role="status"></p></form>\n`;
}

/* ---------- Montaggio ---------- */
const md = new MarkdownIt({ html: false, linkify: true, typographer: false });
md.linkify.set({ fuzzyEmail: false, fuzzyLink: false });
md.use(formule).use(evidenzia).use(note).use(citazioni).use(blocchi).use(riquadri).use(testi);
md.renderer.rules.footnote_block_open = () => '<section class="note"><h2>Note</h2><ol>\n';

const recinto = md.renderer.rules.fence;
md.renderer.rules.fence = (t, i, o, env, self) => {
  const [tipo, ...resto] = t[i].info.trim().split(/\s+/);
  const titolo = resto.join(' ');
  if (tipo === 'test') return test(t[i].content, titolo, env, md);
  if (tipo === 'mappa' || tipo === 'concetti') {
    const corpo = tipo === 'mappa'
      ? mappaMentale(t[i].content, (s) => riga(md, s, env))
      : mappaConcettuale(t[i].content);
    return `<figure class="mappa ${tipo}">${corpo}<figcaption>${titolo ? `<span>${esc(titolo)}</span>` : ''}<button type="button" class="ingrandisci">A tutto schermo</button></figcaption></figure>\n`;
  }
  return recinto(t, i, o, env, self);
};

/* ---------- Approfondimenti ---------- */
function voci(elenco, env) {
  return elenco.map(({ opera, titolo, url, nota }) => {
    const n = nota ? `<p>${riga(md, nota, env)}</p>` : '';
    if (opera) {
      const v = env.bib.get(opera);
      if (!v) env.mancanti.add(opera);
      return `<li>${v ? `<span class="che">${formatta(v)}</span>` : `<span class="rif-manca">@${esc(opera)}</span>`}${n}</li>`;
    }
    if (!/^https?:\/\//i.test(url || '')) return titolo ? `<li><span class="che">${esc(titolo)}</span>${n}</li>` : '';
    let sito = '';
    try { sito = new URL(url).hostname.replace(/^www\./, ''); } catch { /* indirizzo incompleto */ }
    return `<li><span class="che"><a href="${esc(url)}" rel="noopener">${esc(titolo || sito || url)}</a>${titolo && sito ? ` <small>${esc(sito)}</small>` : ''}</span>${n}</li>`;
  }).join('');
}
function perApprofondire(elenco, env) {
  const html = voci(elenco, env);
  if (!html) return '';
  env.indice.push({ id: 'per-approfondire', testo: 'Per approfondire', html: 'Per approfondire' });
  return `<section class="approfondimenti"><h2 id="per-approfondire">Per approfondire</h2><ul>${html}</ul></section>\n`;
}

/**
 * @param {string} testo Markdown della lezione, senza intestazione
 * @param {{bib?: Map, risolvi?: (src: string) => string, approfondimenti?: object[]}} opzioni
 */
export function rendi(testo, { bib = new Map(), risolvi = (s) => s, approfondimenti = [] } = {}) {
  const env = { bib, risolvi, citati: new Set(), mancanti: new Set(), indice: [], ancore: new Set(['per-approfondire']), nTest: 0 };
  let html = md.render(testo, env);
  const fine = perApprofondire(approfondimenti, env);
  const note = html.lastIndexOf('<section class="note">'); // gli approfondimenti precedono le note
  html = note < 0 ? html + fine : html.slice(0, note) + fine + html.slice(note);
  const opere = [...bib.values()].filter((v) => env.citati.has(v.chiave));
  return {
    html,
    indice: env.indice,
    citati: [...env.citati],
    mancanti: [...env.mancanti],
    opere: opere.map((v) => ({ chiave: v.chiave, html: formatta(v) })),
  };
}
/** Le voci della pagina Risorse: siti con titolo, indirizzo e una nota facoltativa */
export const rendiRisorse = (elenco, { bib = new Map(), risolvi = (s) => s } = {}) =>
  voci(elenco, { bib, risolvi, citati: new Set(), mancanti: new Set() });

/* ---------- Titolo, sommario e obiettivi ---------- */
// Solo grassetto, corsivo, evidenziato e barrato: questi testi compaiono anche dentro altri collegamenti
const breve = new MarkdownIt('zero').enable(['emphasis', 'strikethrough', 'escape']).use(evidenzia);
export const rendiRiga = (s) => breve.renderInline(s || '');
/** Lo stesso testo senza i segni, dove l'HTML non può stare: scheda del browser, messaggi */
export const senzaSegni = (s) =>
  breve.parseInline(s || '', {})[0].children.map((t) => (t.type === 'softbreak' ? ' ' : t.content)).join('');
