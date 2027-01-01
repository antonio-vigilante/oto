// Editor delle lezioni: lavora nel browser, conserva le modifiche sul dispositivo
// e le pubblica su GitHub quando lo decidi tu.
import { cartellaDi, rendi, rendiRiga, senzaSegni, slug, youtube } from '../lib/rendi.js';
import { archivio, esc, formatta, leggiBib, proponiChiave, scriviVoce } from '../lib/bib.js';
import { COLORI, leggiLezione, scriviLezione } from '../lib/lezione.js';
import { BIB, CARTELLA, SITO, base64, carica, impronta, provaScrittura, pubblica } from '../lib/github.js';
import { FORMULA, formula } from '../lib/formule.js';
import { attiva } from './interattivi.js';

const radice = document.getElementById('editor');
const vista = radice.querySelector('main');
const palestra = 'palestra' in radice.dataset; // esercizi sul sito di Oto: niente GitHub
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- Memoria del dispositivo ---------- */
const CONTO = `scrivi:${radice.dataset.radice}`;
const conto = {
  leggi: () => { try { return JSON.parse(localStorage.getItem(CONTO)); } catch { return null; } },
  scrivi: (v) => { try { v ? localStorage.setItem(CONTO, JSON.stringify(v)) : localStorage.removeItem(CONTO); } catch { /* memoria non disponibile */ } },
};
const cassetto = (() => {
  const apri = new Promise((ok, no) => {
    const r = indexedDB.open('scrivi', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('modifiche');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  apri.catch(() => {});
  const fai = async (modo, f) => {
    const db = await apri;
    return new Promise((ok, no) => {
      const t = db.transaction('modifiche', modo);
      const r = f(t.objectStore('modifiche'));
      t.oncomplete = () => ok(r?.result);
      t.onerror = () => no(t.error);
    });
  };
  return {
    metti: (k, v) => fai('readwrite', (s) => s.put(v, k)),
    togli: (k) => fai('readwrite', (s) => s.delete(k)),
    tutto: async () => {
      const [k, v] = await Promise.all([fai('readonly', (s) => s.getAllKeys()), fai('readonly', (s) => s.getAll())]);
      return k.map((x, i) => [x, v[i]]);
    },
  };
})();

/* ---------- Stato ---------- */
const st = {
  conto: palestra ? null : conto.leggi(),
  lezioni: new Map(), // id → { ...lezione, sporca, nuova }
  immagini: new Map(), // nome → data URL, non ancora pubblicate; anche i PDF
  bibTesto: '', bib: new Map(), bibSporca: false,
  sito: { percorsi: [] }, sitoSporco: false,
  oid: {},
  id: null,
};
const spazio = () => (st.conto ? st.conto.repo : 'prova') + '|';
/** I browser non aprono un PDF da un data URL: per l'anteprima serve un indirizzo temporaneo */
const aperti = new Map(); // data URL → indirizzo temporaneo
function temporaneo(url) {
  if (!aperti.has(url)) aperti.set(url, URL.createObjectURL(new Blob([Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))], { type: 'application/pdf' })));
  return aperti.get(url);
}
/** Indirizzo di un'immagine o di un PDF: anche di quelli non ancora pubblicati */
const risolvi = (s) => (st.immagini.has(s) ? (cartellaDi(s) === 'documenti' ? temporaneo(st.immagini.get(s)) : st.immagini.get(s)) : /^(https?:|data:)/.test(s) ? s : radice.dataset.radice + (s.startsWith('/') ? s.slice(1) : `${cartellaDi(s)}/${s}`));
const conserva = (k, v) => cassetto.metti(spazio() + k, v).catch(() => avvisa('Non riesco a salvare le modifiche su questo dispositivo: pubblica prima di chiudere la pagina.', true));
const scorda = (k) => cassetto.togli(spazio() + k).catch(() => {});

let timerMsg;
function avvisa(testo, errore = false) {
  const m = $('.messaggio');
  m.textContent = testo;
  m.classList.toggle('errore', errore);
  m.hidden = false;
  clearTimeout(timerMsg);
  timerMsg = setTimeout(() => (m.hidden = true), Math.max(errore ? 9000 : 4500, testo.length * 75));
}

/** Senza GitHub si vede solo la pagina per collegarsi: chi visita il sito non deve trovare un editor aperto */
const chiuso = () => !st.conto && !palestra;

async function avvia() {
  if (chiuso()) return vai('collega');
  vista.innerHTML = '<p class="aiuto" style="margin-top:2rem">Carico le lezioni…</p>';
  let d;
  try {
    if (st.conto) d = await carica(st.conto);
    else d = await (await fetch(`${radice.dataset.radice}contenuti.json`)).json();
  } catch (e) {
    vai('collega');
    avvisa(e.message, true);
    return;
  }
  st.oid = d.oid || {};
  st.bibTesto = d.bib;
  st.sito = JSON.parse(d.sito);
  st.bibSporca = st.sitoSporco = false;
  st.lezioni.clear();
  st.immagini.clear();
  for (const l of d.lezioni) {
    try { const x = leggiLezione(l.testo, l.id); st.lezioni.set(l.id, { ...x, inRete: !x.bozza }); }
    catch (e) { st.lezioni.set(l.id, { ...leggiLezione(l.testo.replace(/^---[\s\S]*?\n---\n/, ''), l.id), rotta: e.message }); }
  }
  // riprende il lavoro lasciato su questo dispositivo, con la versione da cui era partito
  try {
    for (const [k, v] of await cassetto.tutto()) {
      if (!k.startsWith(spazio())) continue;
      const nome = k.slice(spazio().length);
      if (nome === 'bib') { st.bibTesto = v.testo; st.bibSporca = true; if (st.conto) st.oid[BIB] = v.oid; }
      else if (nome === 'sito') { st.sito = v.sito; st.sitoSporco = true; if (st.conto) st.oid[SITO] = v.oid; }
      else if (nome.startsWith('img:')) st.immagini.set(nome.slice(4), v);
      else { const id = nome.slice(4); st.lezioni.set(id, { ...v.lezione, sporca: true, inRete: !!st.lezioni.get(id)?.inRete }); if (st.conto) st.oid[CARTELLA + nome.slice(4) + '.md'] = v.oid; }
    }
  } catch { /* senza memoria locale si lavora lo stesso */ }
  st.sito.percorsi ||= [];
  st.sito.home ||= [];
  st.bib = archivio(st.bibTesto);
  vai('lezioni');
}

let area_; // la casella in cui si scrive la lezione

/* ---------- Finestre ---------- */
function finestra(titolo, corpo, { conferma = 'Inserisci', annulla = 'Annulla', apri } = {}) {
  return new Promise((ok) => {
    const d = document.createElement('dialog');
    d.className = 'modale';
    d.innerHTML = `<form method="dialog"><h2>${esc(titolo)}</h2>${corpo}<div class="fine"><button type="button" class="secondario annulla">${annulla}</button>${conferma ? `<button class="pulsante">${conferma}</button>` : ''}</div></form>`;
    document.body.append(d);
    let esito = null;
    // chiudendo una finestra il browser riporta il cursore all'inizio: va rimesso dov'era
    const punto = area_?.isConnected ? [area_.selectionStart, area_.selectionEnd] : null;
    const chiudi = (v) => { esito = v; d.close(); };
    $('.annulla', d).onclick = () => chiudi(null);
    $('form', d).onsubmit = (e) => { e.preventDefault(); chiudi(new FormData(e.target)); };
    d.addEventListener('close', () => { d.remove(); if (punto && area_.isConnected) area_.setSelectionRange(...punto); ok(esito); });
    d.showModal();
    apri?.(d, chiudi);
  });
}
const chiediConferma = (titolo, testo, conferma) => finestra(titolo, `<p>${testo}</p>`, { conferma });
const campo = (etichetta, nome, valore = '', altro = '', aiuto = '') =>
  `<label class="campo"><span>${etichetta}</span><input name="${nome}" value="${esc(valore)}" ${altro}>${aiuto && `<small>${aiuto}</small>`}</label>`;
const area = (etichetta, nome, valore = '', righe = 3, altro = '', aiuto = '') =>
  `<label class="campo"><span>${etichetta}</span><textarea name="${nome}" rows="${righe}" ${altro}>${esc(valore)}</textarea>${aiuto && `<small>${aiuto}</small>`}</label>`;

/* ---------- Navigazione ---------- */
const viste = { lezioni: vediLezioni, bibliografia: vediBib, sito: vediSito, collega: vediCollega };
function vai(nome) {
  if (chiuso()) nome = 'collega';
  $$('.cima button').forEach((b) => (b.hidden = chiuso() && b.dataset.vai !== 'collega'));
  salvaAdesso();
  st.id = null;
  $$('.cima button').forEach((b) => (b.dataset.vai === nome ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  viste[nome]();
  scrollTo(0, 0);
}
const torna = $('.torna a');
torna.hidden = self !== top; // nella palestra l'editor sta dentro un'altra pagina
// uscendo, il browser interrompe i salvataggi in corso: prima si finisce, poi si va (al più dopo due secondi)
torna.onclick = async (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  await Promise.race([salvaAdesso(), new Promise((ok) => setTimeout(ok, 2000))]);
  location.href = torna.href;
};
$('.cima').addEventListener('click', (e) => { const n = e.target.dataset.vai; if (n) vai(n); });
const avvisoProva = () => !palestra ? '' : `<p class="avviso-prova">Questa è una palestra: prova tutto, non puoi rompere niente. Ciò che scrivi resta solo in questo browser. <button type="button" data-daccapo>Ricomincia da capo</button></p>`;
vista.addEventListener('click', async (e) => {
  if (e.target.closest('[data-daccapo]') && (await chiediConferma('Ricominciare da capo?', 'Le tue prove in questo browser saranno cancellate.', 'Ricomincia'))) {
    for (const [k] of await cassetto.tutto().catch(() => [])) if (k.startsWith(spazio())) await cassetto.togli(k);
    avvia();
  }
});

/* ---------- Home: l'elenco sta in sito.json, così si cambia con una sola pubblicazione ---------- */
const toccaSito = () => { st.sitoSporco = true; conserva('sito', { sito: st.sito, oid: st.oid[SITO] }); };
function mettiInHome(id, si) {
  if (st.sito.home.includes(id) === si) return;
  st.sito.home = si ? [...st.sito.home, id] : st.sito.home.filter((x) => x !== id);
  toccaSito();
}

/* ---------- Lezioni ---------- */
const daPubblicare = () => [...st.lezioni.values()].filter((l) => l.sporca).map((l) => l.id);
function vediLezioni() {
  const gruppi = [...st.sito.percorsi, { id: null, titolo: 'Senza percorso', colore: 'giallo' }];
  const noti = new Set(st.sito.percorsi.map((p) => p.id));
  const di = (p) => [...st.lezioni.values()].filter((l) => (p.id === null ? !noti.has(l.percorso) : l.percorso === p.id)).sort((a, b) => a.ordine - b.ordine);
  vista.innerHTML = `${avvisoProva()}<div class="testa-vista"><h1>Lezioni</h1><button type="button" class="pulsante" id="nuova">Nuova lezione</button></div>${st.conto && daPubblicare().length > 1 ? `<p><button type="button" class="secondario" id="pubblica">Pubblica tutto (${daPubblicare().length} lezioni)</button></p>` : ''}` +
    gruppi.map((p) => {
      const l = di(p);
      return l.length ? `<section data-colore="${esc(p.colore)}"><h2>${esc(p.titolo)}</h2><ul class="righe">${l.map((x) =>
        `<li><button type="button" data-id="${esc(x.id)}"><strong>${rendiRiga(x.titolo)}</strong>${x.bozza ? ' <em class="bozza">bozza</em>' : ''}${st.sito.home.includes(x.id) ? ' <em class="bozza">in home</em>' : ''}${x.sporca ? '<span class="stato">da pubblicare</span>' : ''}</button></li>`).join('')}</ul></section>` : '';
    }).join('') + (st.lezioni.size ? '' : '<p>Non ci sono ancora lezioni.</p>');
  $('#nuova').onclick = nuovaLezione;
  if ($('#pubblica')) $('#pubblica').onclick = () => manda(...daPubblicare());
  $$('[data-id]', vista).forEach((b) => (b.onclick = () => apriLezione(b.dataset.id)));
}

const sceltaPercorso = (ora) => `<label class="campo"><span>Percorso</span><select name="percorso">${st.sito.percorsi.map((p) =>
  `<option value="${esc(p.id)}" ${p.id === ora ? 'selected' : ''}>${esc(p.titolo)}${p.classe ? ` (${esc(p.classe)})` : ''}</option>`).join('')}<option value="" ${st.sito.percorsi.some((p) => p.id === ora) ? '' : 'selected'}>Nessuno</option></select></label>`;

async function nuovaLezione() {
  const d = await finestra('Nuova lezione', campo('Titolo', 'titolo', '', 'required autocomplete="off"') + sceltaPercorso(st.sito.percorsi[0]?.id) + '<label class="spunta"><input type="checkbox" name="home" checked><span>Mostra nella home</span></label>', { conferma: 'Crea' });
  if (!d || !d.get('titolo').trim()) return;
  const titolo = d.get('titolo').trim(), percorso = d.get('percorso');
  let id = slug(titolo);
  for (let i = 2; st.lezioni.has(id); i++) id = `${slug(titolo)}-${i}`;
  const ordine = Math.max(0, ...[...st.lezioni.values()].filter((l) => l.percorso === percorso).map((l) => l.ordine)) + 1;
  const oggi = new Date();
  const data = [oggi.getFullYear(), oggi.getMonth() + 1, oggi.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  st.lezioni.set(id, { id, titolo, percorso, ordine, data, sommario: '', obiettivi: [], approfondimenti: [], bozza: false, altro: {}, testo: '', nuova: true });
  segnaSporca(id);
  mettiInHome(id, d.has('home'));
  apriLezione(id);
}

function segnaSporca(id) {
  const l = st.lezioni.get(id);
  if (!l) return;
  l.sporca = true;
  return conserva('lez:' + id, { lezione: { ...l }, oid: st.oid[CARTELLA + id + '.md'] });
}
let timer = null, daSalvare = null;
function salvaTraPoco(id) { daSalvare = id; clearTimeout(timer); timer = setTimeout(salvaAdesso, 500); }
let ultimo; // l'ultimo salvataggio avviato
function salvaAdesso() { clearTimeout(timer); if (daSalvare) ultimo = segnaSporca(daSalvare); daSalvare = null; return ultimo; }
addEventListener('pagehide', salvaAdesso);
document.addEventListener('visibilitychange', () => document.hidden && salvaAdesso());

const STRUMENTI = [
  ['Titolo', () => riga('## ')], ['<b>G</b>', () => avvolgi('**'), 'Grassetto'], ['<i>C</i>', () => avvolgi('*'), 'Corsivo'], ['<mark>E</mark>', () => avvolgi('=='), 'Evidenzia'],
  // da qui in poi stanno sotto «Aggiungi»
  ['Fonte @', fonte], ['Citazione', citazione], ['Testo', lettura], ['Immagine', immagine], ['PDF', documento], ['Video', video],
  ['Mappa mentale', () => mappa('mappa')], ['Mappa concettuale', () => mappa('concetti')], ['Formula', scriviFormula], ['Test', domanda], ['Riquadro', riquadro], ['Elenco', () => riga('- ')],
];
const IN_VISTA = 4;

function apriLezione(id) {
  const l = st.lezioni.get(id);
  if (l.rotta) return avvisa(`${l.rotta}. Correggi il file su GitHub.`, true);
  st.id = id;
  const colore = st.sito.percorsi.find((p) => p.id === l.percorso)?.colore || 'giallo';
  const tasti = STRUMENTI.map(([n, , t], i) => `<button type="button" data-s="${i}" ${t ? `aria-label="${t}" title="${t}"` : ''}>${n}</button>`);
  vista.innerHTML = `<div data-colore="${esc(colore)}" id="lavoro">
    <div class="testa-vista"><h1>${rendiRiga(l.titolo)}</h1></div>
    <details class="scheda-lezione"><summary>Impostazioni della lezione</summary><div>
      <p class="aiuto">In titolo, sommario e obiettivi puoi scrivere **grassetto**, *corsivo* e ==evidenziato==.</p>
      ${campo('Titolo', 'titolo', l.titolo)}
      <div class="due">${sceltaPercorso(l.percorso)}${campo('Posizione nel percorso', 'ordine', l.ordine, 'type="number" inputmode="numeric" min="0"')}${campo('Data', 'data', l.data, 'type="date"')}</div>
      ${area('Sommario', 'sommario', l.sommario, 3)}
      ${area('Obiettivi', 'obiettivi', l.obiettivi.join('\n'), 3, '', 'Uno per riga. Compaiono sotto «Alla fine saprai».')}
      <label class="spunta"><input type="checkbox" name="home" ${st.sito.home.includes(id) ? 'checked' : ''}><span>Mostra nella home</span></label>
      <label class="spunta"><input type="checkbox" name="bozza" ${l.bozza ? 'checked' : ''}><span>Bozza: conservala su GitHub senza mostrarla sul sito</span></label>
      <button type="button" class="secondario" id="scarica">Scarica il file</button>
      <button type="button" class="secondario pericolo" id="elimina">Elimina la lezione</button>
    </div></details>
    <details class="scheda-lezione" id="appro"><summary></summary><div></div></details>
    <div class="attrezzi">
      <div class="modi"><button type="button" data-modo="scrivi" aria-pressed="true">Testo</button><button type="button" data-modo="anteprima" aria-pressed="false">Anteprima</button><button type="button" class="pulsante" id="pubblica">Pubblica</button></div>
      <div class="strumenti">${tasti.slice(0, IN_VISTA).join('')}<button type="button" id="aggiungi" aria-expanded="false" aria-controls="altri">Aggiungi</button></div>
      <div class="altri" id="altri" hidden>${tasti.slice(IN_VISTA).join('')}</div>
      <div class="proposte" hidden></div>
    </div>
    <div class="fogli" data-modo="scrivi"><textarea id="testo" aria-label="Testo della lezione" placeholder="Scrivi qui la lezione. I pulsanti in alto inseriscono citazioni, immagini, video, mappe e test. Ogni «Titolo» apre una nuova schermata in classe.">${esc(l.testo)}</textarea><div id="anteprima" class="prosa"></div></div></div>`;
  area_ = $('#testo');
  attiva($('#anteprima'));

  $('.scheda-lezione').addEventListener('input', (e) => {
    const { name, value, checked } = e.target;
    if (name === 'bozza') l.bozza = checked;
    else if (name === 'home') mettiInHome(id, checked);
    else if (name === 'ordine') l.ordine = Number(value) || 0;
    else if (name === 'obiettivi') l.obiettivi = value.split('\n').map((s) => s.trim()).filter(Boolean);
    else if (name === 'titolo') { l.titolo = value.trim() || id; $('#lavoro h1').innerHTML = rendiRiga(l.titolo); }
    else l[name] = value;
    if (name === 'percorso') $('#lavoro').dataset.colore = st.sito.percorsi.find((p) => p.id === value)?.colore || 'giallo';
    salvaTraPoco(id);
  });
  area_.addEventListener('input', () => { l.testo = area_.value; cresci(); proponi(); salvaTraPoco(id); anteprimaTraPoco(); });
  area_.addEventListener('click', proponi);
  const altri = $('#altri');
  const apriAltri = (si) => { altri.hidden = !si; $('#aggiungi').setAttribute('aria-expanded', si); };
  $('#aggiungi').onclick = () => apriAltri(altri.hidden);
  $('.attrezzi').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) { apriAltri(false); mostraModo('scrivi'); STRUMENTI[b.dataset.s][1](); } });
  $('.attrezzi').addEventListener('keydown', (e) => { if (e.key === 'Escape' && !altri.hidden) { apriAltri(false); $('#aggiungi').focus(); } });
  $('#lavoro').addEventListener('pointerdown', (e) => { if (!e.target.closest('#altri, #aggiungi')) apriAltri(false); });
  // il tocco sui pulsanti non deve far perdere il punto in cui si scrive
  $('.attrezzi').addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.target.closest('.strumenti, .altri, .proposte')) e.preventDefault(); });
  $$('[data-modo]', $('.modi')).forEach((b) => (b.onclick = () => mostraModo(b.dataset.modo)));
  $('#pubblica').onclick = () => manda(id);
  $('#elimina').onclick = () => elimina(id);
  $('#scarica').onclick = () => scarica(`${id}.md`, scriviLezione(l));
  vediAppro(l);
  cresci();
  anteprima();
  scrollTo(0, 0);
}
const nomeSito = (x) => `<strong>${esc(x.titolo || x.url)}</strong><small>${esc(x.url)}</small>`;
const righeAppro = (a, nome) => (a.length ? `<ul class="righe">${a.map((x, i) => `<li class="voce-appro"><button type="button" data-m="${i}">${nome(x)}</button>${i ? `<button type="button" class="secondario" data-sposta="${i}" aria-label="Sposta in alto">↑</button>` : ''}</li>`).join('')}</ul>` : '');
/** I tasti di un elenco di letture e siti: sposta, aggiungi un sito, modifica o togli */
async function toccaAppro(b, a, cambia, nota) {
  if (b.dataset.sposta) { const i = +b.dataset.sposta; a.splice(i - 1, 0, ...a.splice(i, 1)); return cambia(); }
  if (b.dataset.n === 'sito') {
    const x = await modificaAppro({ titolo: '', url: '', nota: '' }, true, nota);
    if (x) { a.push(x); cambia(); }
  } else if (b.dataset.m) {
    const i = +b.dataset.m, x = await modificaAppro(a[i], false, nota);
    if (x) { x.togli ? a.splice(i, 1) : (a[i] = x); cambia(); }
  }
}
/* Approfondimenti: letture dalla bibliografia e siti, in fondo alla lezione */
function vediAppro(l) {
  const a = l.approfondimenti ||= []; // le modifiche salvate prima di questa funzione non hanno il campo
  $('#appro summary').textContent = a.length ? `Approfondimenti (${a.length})` : 'Approfondimenti';
  const nome = (x) => {
    if (!x.opera) return nomeSito(x);
    const v = st.bib.get(x.opera);
    return v ? `<strong>${esc(v.titolo)}</strong><small>${esc(v.breve)} ${esc(v.anno)}</small>` : `<strong>@${esc(x.opera)}</strong><small>Manca in bibliografia</small>`;
  };
  $('#appro > div').innerHTML = `<p class="aiuto">Letture e siti per chi vuole saperne di più. Compaiono in fondo alla lezione, sotto «Per approfondire».</p>
    ${righeAppro(a, nome)}
    <p><button type="button" class="secondario" data-n="opera">Aggiungi una lettura</button> <button type="button" class="secondario" data-n="sito">Aggiungi un sito</button></p>`;
  const cambia = () => { segnaSporca(l.id); if (st.id === l.id) { vediAppro(l); anteprima(); } };
  $('#appro > div').onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.n === 'opera') {
      const opera = await scegliOpera('Aggiungi una lettura');
      const x = opera && (await modificaAppro({ opera, nota: '' }, true));
      if (x) { a.push(x); cambia(); }
    } else toccaAppro(b, a, cambia);
  };
}
async function modificaAppro(x, nuovo, [etichetta, aiuto] = ['Perché leggerlo', 'Facoltativo: una o due righe, per esempio quali pagine.']) {
  const v = x.opera && st.bib.get(x.opera);
  const d = await finestra(x.opera ? 'Lettura' : 'Sito', (x.opera ? `<p>${v ? formatta(v) : '@' + esc(x.opera)}</p>` : campo('Indirizzo', 'url', x.url, 'required inputmode="url" autocapitalize="off" autocomplete="off" placeholder="https://…"') + campo('Titolo', 'titolo', x.titolo, 'required')) +
    area(etichetta, 'nota', x.nota || '', 3, '', aiuto) + (nuovo ? '' : '<button type="button" class="secondario pericolo" data-togli>Togli</button>'), {
    conferma: nuovo ? 'Aggiungi' : 'Salva',
    apri: (f, chiudi) => { const t = $('[data-togli]', f); if (t) t.onclick = () => chiudi({ togli: true }); },
  });
  if (!d || d.togli) return d;
  const nota = d.get('nota').trim().replace(/\s*\n\s*/g, ' ');
  if (x.opera) return { opera: x.opera, nota };
  let url = d.get('url').trim();
  if (!/^[a-z][a-z\d+.-]*:/i.test(url)) url = 'https://' + url;
  if (!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url)) { avvisa('Questo non sembra l\'indirizzo di un sito.', true); return null; }
  return { titolo: d.get('titolo').trim(), url, nota };
}
function mostraModo(m) {
  $('.fogli').dataset.modo = m;
  $$('.modi [data-modo]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.modo === m));
  if (m === 'anteprima') anteprima();
}
function cresci() {
  if (CSS.supports('field-sizing', 'content')) return;
  const y = scrollY;
  area_.style.height = 'auto';
  area_.style.height = area_.scrollHeight + 'px';
  scrollTo(0, y);
}
let timerAnt;
const anteprimaTraPoco = () => { clearTimeout(timerAnt); timerAnt = setTimeout(anteprima, 350); };
function anteprima() {
  const l = st.lezioni.get(st.id), p = $('#anteprima');
  if (!l || !p) return;
  const r = rendi(l.testo, { bib: st.bib, approfondimenti: l.approfondimenti, risolvi });
  const avviso = r.mancanti.length ? `<p class="avviso">Mancano in bibliografia: ${r.mancanti.map((k) => '@' + esc(k)).join(', ')}</p>` : '';
  p.innerHTML = r.html.trim() ? avviso + r.html + (r.opere.length ? `<section class="opere"><h2>Opere citate</h2><ul class="voci">${r.opere.map((o) => `<li id="rif-${esc(o.chiave)}"><span class="voce">${o.html}</span></li>`).join('')}</ul></section>` : '') : '<p class="aiuto">Qui vedrai la lezione come apparirà agli studenti.</p>';
}

/* ---------- Inserimenti ---------- */
function inserisci(testo, da = area_.selectionStart, a = area_.selectionEnd, scegli) {
  area_.focus();
  area_.setSelectionRange(da, a);
  if (!document.execCommand('insertText', false, testo)) {
    area_.setRangeText(testo, da, a, 'end');
    area_.dispatchEvent(new Event('input'));
  }
  if (scegli) area_.setSelectionRange(da + scegli[0], da + scegli[1]);
}
/** Blocco separato dal resto con righe vuote */
function blocco(testo) {
  const { value: v, selectionEnd: p } = area_;
  const prima = v.slice(0, p).trimEnd(), dopo = v.slice(p).trimStart();
  const pieno = (prima ? '\n\n' : '') + testo + '\n' + (dopo ? '\n' : '');
  inserisci(pieno, prima.length, v.length - dopo.length);
}
function avvolgi(s) {
  const { selectionStart: a, selectionEnd: b, value } = area_;
  const t = value.slice(a, b);
  inserisci(s + t + s, a, b, t ? [0, t.length + 2 * s.length] : [s.length, s.length]);
}
function riga(s) {
  const { selectionStart: a, value } = area_;
  const inizio = value.lastIndexOf('\n', a - 1) + 1;
  if (value.slice(inizio, a).trim() || s === '- ') return inserisci(s, inizio, inizio, [a - inizio + s.length, a - inizio + s.length]);
  inserisci((value.slice(0, inizio).trimEnd() && !value.slice(0, inizio).endsWith('\n\n') ? '\n' : '') + s, inizio, a);
}

function proponi() {
  const b = $('.proposte');
  const p = area_.selectionStart;
  const m = p === area_.selectionEnd && /(?:^|[\s(\[;—–-])@([\p{L}\d_:-]*)$/u.exec(area_.value.slice(Math.max(0, p - 60), p));
  const cerca = m ? m[1].toLowerCase() : null;
  const voci = m ? [...st.bib.values()].filter((v) => v.chiave.toLowerCase() !== cerca && `${v.chiave} ${v.breve} ${v.titolo}`.toLowerCase().includes(cerca)).slice(0, 8) : [];
  b.hidden = !voci.length;
  b.innerHTML = voci.map((v) => `<button type="button" data-k="${esc(v.chiave)}">${esc(v.breve)} ${esc(v.anno)}</button>`).join('');
  b.onclick = (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k) { inserisci('@' + k, p - m[1].length - 1, p); b.hidden = true; }
  };
}

/** Sceglie un'opera; permette di aggiungerne una al volo */
async function scegliOpera(titolo) {
  const k = await finestra(titolo, `${campo('Cerca', 'q', '', 'type="search" autocomplete="off"')}<div class="scelte"></div>`, {
    conferma: '',
    apri: (d, chiudi) => {
      const mostra = () => {
        const q = $('input', d).value.toLowerCase();
        $('.scelte', d).innerHTML = [...st.bib.values()].filter((v) => `${v.chiave} ${v.chi.map((p) => p.cognome).join(' ')} ${v.titolo}`.toLowerCase().includes(q))
          .map((v) => `<button type="button" data-k="${esc(v.chiave)}">${esc(v.breve)} ${esc(v.anno)}<small>${esc(v.titolo)}</small></button>`).join('') + '<button type="button" data-nuova><b>Aggiungi un\'opera nuova</b></button>';
      };
      $('input', d).oninput = mostra;
      $('form', d).addEventListener('submit', (e) => { e.stopImmediatePropagation(); e.preventDefault(); }, true);
      $('.scelte', d).onclick = (e) => { const b = e.target.closest('button'); if (b) chiudi(b.dataset.k || { nuova: true }); };
      mostra();
    },
  });
  return k?.nuova ? modificaVoce() : k;
}
async function fonte() {
  const [a, b] = [area_.selectionStart, area_.selectionEnd];
  const k = await scegliOpera('Cita una fonte');
  if (!k) return;
  const d = await finestra('Come la citi?', `${campo('Pagina o capitolo', 'dove', '', 'placeholder="p. 12"', 'Facoltativo.')}
    <fieldset class="gruppo"><legend>Forma</legend><label class="spunta"><input type="radio" name="f" value="g" checked><span>Fra parentesi: (${esc(st.bib.get(k).breve)} ${esc(st.bib.get(k).anno)})</span></label>
    <label class="spunta"><input type="radio" name="f" value="t"><span>Nel discorso: ${esc(st.bib.get(k).breve)} ${esc(st.bib.get(k).anno)}</span></label></fieldset>`);
  if (!d) return;
  const dove = d.get('dove').trim();
  const testo = d.get('f') === 'g' ? `[@${k}${dove ? `, ${dove}` : ''}]` : `@${k}${dove ? ` [${dove}]` : ''}`;
  inserisci((a && !/[\s(]$/.test(area_.value.slice(0, a)) ? ' ' : '') + testo, a, b);
}
const sceltaFonte = () => `<label class="campo"><span>Fonte</span><select name="k"><option value="">Scrivo io la fonte</option>${[...st.bib.values()].map((v) => `<option value="${esc(v.chiave)}">${esc(v.breve)} ${esc(v.anno)}, ${esc(v.titolo)}</option>`).join('')}</select></label>`;
const firmaDi = (d) => [d.get('k') && '@' + d.get('k'), d.get('dove').trim()].filter(Boolean).join(', ');
async function citazione() {
  const scelto = area_.value.slice(area_.selectionStart, area_.selectionEnd);
  const d = await finestra('Citazione', `${area('Testo', 'testo', scelto, 5, 'required')}${sceltaFonte()}${campo('Pagina, oppure fonte per esteso', 'dove', '', 'placeholder="p. 12"')}`);
  if (!d) return;
  const f = firmaDi(d);
  blocco(d.get('testo').trim().split('\n').map((r) => `> ${r}`.trimEnd()).join('\n') + (f ? `\n> — ${f}` : ''));
}
/** Un brano da leggere per intero: numerato, con la fonte e le note subito sotto */
async function lettura() {
  const scelto = area_.value.slice(area_.selectionStart, area_.selectionEnd);
  const d = await finestra('Testo da leggere', `<label class="campo"><span>Tipo</span><select name="tipo"><option value="testo">Prosa: si numerano i paragrafi</option><option value="versi">Versi: si numerano ogni cinque</option></select></label>
    ${campo('Titolo', 'titolo')}${area('Introduzione', 'intro', '', 3, '', 'Facoltativa: due righe per dire da dove viene il brano.')}
    ${area('Testo', 'testo', scelto, 9, 'required', 'Una riga vuota separa i paragrafi, o le strofe. Per spiegare una parola scrivi subito dopo ^[la spiegazione].')}
    ${sceltaFonte()}${campo('Pagina, oppure fonte per esteso', 'dove', '', 'required placeholder="p. 12"')}
    <p class="aiuto">Il sito è pubblico: i brani lunghi devono essere liberi da diritti, traduzione compresa.</p>`, {
    apri: (f) => { $('[name=k]', f).onchange = (e) => ($('[name=dove]', f).required = !e.target.value); },
  });
  if (!d) return;
  // ciò che nel brano sembra un comando (un elenco, un titolo) resta testo
  const riparo = (r) => r.trim().replace(/^(?:[-+*](?= )|#(?=#* )|>|[-=]+$)/, '\\$&').replace(/^(\d+)([.)])(?= )/, '$1\\$2');
  const brano = d.get('testo').trim().split('\n').map((r) => `> ${riparo(r)}`.trimEnd()).join('\n');
  const intro = d.get('intro').trim();
  blocco(`::: ${d.get('tipo')}${d.get('titolo').trim() ? ' ' + d.get('titolo').trim() : ''}\n${intro ? intro + '\n\n' : ''}${brano}\n> — ${firmaDi(d)}\n:::`);
}
async function video() {
  const d = await finestra('Video da YouTube', campo('Indirizzo', 'url', '', 'type="url" required placeholder="https://youtu.be/…"') + campo('Titolo', 'titolo', '', '', 'È ciò che si legge prima di avviare il video.'));
  if (!d) return;
  const url = d.get('url').trim(), t = d.get('titolo').trim().replace(/[[\]]/g, '');
  if (!youtube(url)) return avvisa('Questo non sembra l\'indirizzo di un video di YouTube.', true);
  blocco(t ? `[${t}](${url})` : url);
}
async function immagine() {
  const d = await finestra('Immagine', `${campo('File', 'file', '', 'type="file" accept="image/*" required')}${campo('Descrizione', 'alt', '', 'required', 'Per chi non può vederla.')}${campo('Didascalia', 'did', '', '', 'Facoltativa. Puoi citare una fonte con @.')}`);
  if (!d || !d.get('file')?.size) return;
  let img;
  try { img = await riduci(d.get('file')); } catch { return avvisa('Non riesco a leggere questa immagine. Prova con un file JPG o PNG.', true); }
  const alt = d.get('alt').trim().replace(/[[\]\n]/g, ' '), did = d.get('did').trim().replace(/"/g, '”');
  const nome = allega(alt, img.est, img.url);
  blocco(`![${alt}](${nome}${did ? ` "${did}"` : ''})`);
}
/** Tiene da parte un file fino alla pubblicazione, con un nome che nessuna lezione usa già */
function allega(titolo, est, url) {
  const base = slug(titolo).slice(0, 40);
  let nome = `${base}.${est}`;
  for (let i = 2; st.immagini.has(nome) || [...st.lezioni.values()].some((l) => l.testo.includes(`(${nome}`)); i++) nome = `${base}-${i}.${est}`;
  st.immagini.set(nome, url);
  conserva('img:' + nome, url);
  return nome;
}
const MEGA = 10; // un invio troppo pesante a GitHub fallisce, e uno studente lo scarica dal telefono
async function documento() {
  const d = await finestra('PDF', `${campo('File', 'file', '', 'type="file" accept="application/pdf,.pdf" required', `Al massimo ${MEGA} MB.`)}${campo('Titolo', 'titolo', '', 'required autocomplete="off"', 'È il collegamento che si legge nella lezione.')}
    <p class="aiuto">Chiunque potrà aprire il file: non deve contenere nomi o dati degli studenti.</p>`);
  const file = d?.get('file'), titolo = d?.get('titolo').trim().replace(/[[\]\n]/g, ' ');
  if (!file?.size || !titolo) return;
  if (file.size > MEGA * 1048576) return avvisa(`Questo file pesa ${Math.ceil(file.size / 1048576)} MB: il massimo è ${MEGA}. Riducilo o dividilo in più parti.`, true);
  let url;
  try {
    if (!(await file.slice(0, 1024).text()).includes('%PDF-')) return avvisa('Questo file non è un PDF.', true);
    url = await leggiFile(file);
  } catch { return avvisa('Non riesco a leggere questo file.', true); }
  blocco(`[${titolo}](${allega(titolo, 'pdf', url)})`);
}
const leggiFile = (b) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });
async function riduci(file) {
  const est = { 'image/svg+xml': 'svg', 'image/gif': 'gif', 'image/png': 'png', 'image/webp': 'webp' }[file.type] || 'jpg';
  if (['svg', 'gif'].includes(est) || (['png', 'webp'].includes(est) && file.size < 5e5)) return { url: await leggiFile(file), est };
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1800 / Math.max(b.width, b.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * k), height: Math.round(b.height * k) });
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(b, 0, 0, c.width, c.height);
  return { url: c.toDataURL('image/jpeg', 0.84), est: 'jpg' };
}
async function mappa(tipo) {
  const mentale = tipo === 'mappa';
  const d = await finestra(mentale ? 'Mappa mentale' : 'Mappa concettuale', campo('Titolo', 'titolo') + area('Contenuto', 'testo',
    mentale ? 'Idea centrale\n  Primo ramo\n    dettaglio\n  Secondo ramo' : 'Primo concetto -> relazione -> secondo concetto\nsecondo concetto -> relazione -> terzo concetto', 8, 'required autocapitalize="off"',
    mentale ? 'Una voce per riga. Due spazi all\'inizio della riga la mettono un livello sotto.' : 'Una frase per riga. La freccia si scrive con -> .') +
    (mentale ? '<button type="button" class="secondario" data-r="1">Rientra</button> <button type="button" class="secondario" data-r="-1">Togli il rientro</button>' : '<button type="button" class="secondario" data-f>Inserisci la freccia</button>') +
    '<div class="prosa" data-ant></div>', {
    apri: (f) => {
      const t = $('textarea', f), ant = $('[data-ant]', f);
      const vedi = () => (ant.innerHTML = rendi(`\`\`\`${tipo}\n${t.value.replace(/`{3,}/g, '')}\n\`\`\``).html);
      t.oninput = vedi;
      $$('[data-r]', f).forEach((b) => (b.onclick = () => {
        const i = t.value.lastIndexOf('\n', t.selectionStart - 1) + 1, p = t.selectionStart;
        const sotto = b.dataset.r === '1';
        const togli = sotto ? 0 : Math.min(2, /^ */.exec(t.value.slice(i))[0].length);
        t.setRangeText(sotto ? '  ' : '', i, i + togli, 'preserve');
        t.focus();
        t.setSelectionRange(p + (sotto ? 2 : -togli), p + (sotto ? 2 : -togli));
        vedi();
      }));
      const fr = $('[data-f]', f);
      if (fr) fr.onclick = () => { t.setRangeText(' -> ', t.selectionStart, t.selectionEnd, 'end'); t.focus(); vedi(); };
      vedi();
    },
  });
  if (d) blocco(`\`\`\`${tipo}${d.get('titolo').trim() ? ' ' + d.get('titolo').trim() : ''}\n${d.get('testo').replace(/`{3,}/g, '').trimEnd()}\n\`\`\``);
}
/* Formule. Il punto «|» è dove va il cursore, o ciò che era selezionato; le graffe vuote sono caselle da riempire */
const SIMBOLI = {
  'Di uso comune': [['Frazione', '\\frac{|}{}'], ['Potenza', '^{|}', 'x^{n}'], ['Indice in basso', '_{|}', 'x_{n}'], ['Radice quadrata', '\\sqrt{|}'], ['Radice con indice', '\\sqrt[3]{|}'], ['Parentesi che si adattano', '\\left(|\\right)', '\\left(x\\right)'],
    ['Per', '\\cdot '], ['Per, con la croce', '\\times '], ['Diviso', '\\div '], ['Più o meno', '\\pm '], ['Diverso', '\\neq '], ['Minore o uguale', '\\leq '], ['Maggiore o uguale', '\\geq '], ['Circa uguale', '\\approx '], ['Pi greco', '\\pi '], ['Infinito', '\\infty '], ['Valore assoluto', '\\left\\lvert |\\right\\rvert ', '\\lvert x\\rvert'], ['Gradi', '^\\circ ', '90^\\circ']],
  'Algebra e analisi': [['Sistema', '\\begin{cases} | \\\\ {} \\end{cases}', '\\begin{cases}a\\\\b\\end{cases}'], ['Matrice', '\\begin{pmatrix} | & {} \\\\ {} & {} \\end{pmatrix}', '\\left(\\begin{smallmatrix}a&b\\\\c&d\\end{smallmatrix}\\right)'], ['Seno', '\\sen '], ['Coseno', '\\cos '], ['Tangente', '\\tan '], ['Logaritmo', '\\log_{|}', '\\log_{a}'],
    ['Limite', '\\lim_{x \\to |}', '\\lim_{x\\to a}'], ['Sommatoria', '\\sum_{|}^{}', '\\sum_{i}^{n}'], ['Integrale', '\\int_{|}^{}', '\\int_{a}^{b}'], ['Derivata parziale', '\\partial ']],
  'Insiemi, logica, geometria': [['Appartiene', '\\in '], ['Non appartiene', '\\notin '], ['Sottoinsieme', '\\subseteq '], ['Unione', '\\cup '], ['Intersezione', '\\cap '], ['Insieme vuoto', '\\emptyset '], ['Numeri naturali', '\\mathbb{N} '], ['Numeri interi', '\\mathbb{Z} '], ['Numeri razionali', '\\mathbb{Q} '], ['Numeri reali', '\\mathbb{R} '],
    ['Per ogni', '\\forall '], ['Esiste', '\\exists '], ['Implica', '\\Rightarrow '], ['Se e solo se', '\\Leftrightarrow '], ['Vettore', '\\vec{|}', '\\vec{v}'], ['Segmento', '\\overline{|}', '\\overline{AB}'], ['Angolo', '\\widehat{|}', '\\widehat{ABC}'], ['Perpendicolare', '\\perp '], ['Parallelo', '\\parallel ']],
  'Lettere greche': ['alpha', 'beta', 'gamma', 'delta', 'varepsilon', 'theta', 'lambda', 'mu', 'rho', 'sigma', 'varphi', 'omega', 'Delta', 'Sigma', 'Omega'].map((n) => [n.replace('var', ''), `\\${n} `]),
};
const CASELLA = /(?<=[\w^\]}]|(?:\\\\|&) ){}/g; // «{}» all'inizio non è una casella: serve a scrivere gli isotopi
async function scriviFormula() {
  const { value, selectionStart: a, selectionEnd: b } = area_;
  // se il cursore è dentro una formula, si modifica quella
  const gia = [...value.matchAll(new RegExp(FORMULA, 'gu'))].find((m) => m.index < b && m.index + m[0].length > a && m.index <= a && m.index + m[0].length >= b);
  const aSe = gia ? gia[1] !== undefined : !value.slice(value.lastIndexOf('\n', a - 1) + 1, a).trim() && !/^[^\n]*\S/.test(value.slice(b));
  const pulsanti = Object.entries(SIMBOLI).map(([g, voci], i) => `<details class="simboli" ${i ? '' : 'open'}><summary>${g}</summary><div>${voci.map(([n, t, v]) =>
    `<button type="button" data-t="${esc(t)}" aria-label="${esc(n)}" title="${esc(n)}">${formula(v || t.replace('|', 'x').replaceAll('{}', '{y}')).html}</button>`).join('')}</div></details>`).join('');
  const d = await finestra(gia ? 'Modifica la formula' : 'Formula', `<div class="prosa vista-formula" data-ant aria-live="polite"></div>
    ${area('Formula', 'tex', gia ? (gia[1] ?? gia[2]).trim() : value.slice(a, b), 2, 'required autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false"', 'Scrivi numeri, lettere e segni dalla tastiera; per il resto usa i pulsanti. Se conosci LaTeX, puoi scriverlo qui.')}
    <p><button type="button" class="secondario" data-avanti>Vai alla casella vuota</button></p>${pulsanti}
    <fieldset class="gruppo"><legend>Dove va</legend><label class="spunta"><input type="radio" name="f" value="riga" ${aSe ? '' : 'checked'}><span>Dentro la frase</span></label>
    <label class="spunta"><input type="radio" name="f" value="se" ${aSe ? 'checked' : ''}><span>Su una riga a sé, al centro</span></label></fieldset>`, {
    conferma: gia ? 'Salva' : 'Inserisci',
    apri: (f) => {
      const t = $('[name=tex]', f), ant = $('[data-ant]', f), avanti = $('[data-avanti]', f);
      const caselle = () => [...t.value.matchAll(CASELLA)].map((m) => m.index + 1);
      const vedi = () => {
        const r = formula(t.value.replace(CASELLA, '{\\square}'), true);
        ant.innerHTML = !t.value.trim() ? '<p class="aiuto">Qui vedrai la formula.</p>' : r.errore ? '<p class="aiuto">La formula non è ancora completa, oppure contiene un errore.</p>' : `<div class="formula scorri" tabindex="0">${r.html}</div>`;
        avanti.disabled = !caselle().length;
      };
      t.oninput = vedi;
      avanti.onclick = () => {
        const c = caselle(), p = c.find((x) => x > t.selectionStart) ?? c[0];
        t.focus();
        t.setSelectionRange(p, p);
      };
      $$('.simboli button', f).forEach((k) => {
        k.onpointerdown = (e) => { if (e.pointerType === 'mouse') e.preventDefault(); };
        k.onclick = () => {
          const [i, j] = [t.selectionStart, t.selectionEnd], dentro = t.value.slice(i, j), [prima, dopo] = k.dataset.t.split('|');
          t.setRangeText(dopo === undefined ? prima : prima + dentro + dopo, i, j, 'end');
          t.focus();
          if (dopo !== undefined) {
            const p = i + prima.length + dentro.length, vuota = dentro && dopo.indexOf('{}');
            const q = dentro && vuota >= 0 ? p + vuota + 1 : p;
            t.setSelectionRange(q, q);
          }
          vedi();
        };
      });
      vedi();
      t.focus();
    },
  });
  // un dollaro chiuderebbe la formula, una riga vuota la spezzerebbe
  const tex = d?.get('tex').replace(/\\?\$/g, '').replace(/\n\s*\n/g, '\n').trim();
  if (!tex) return;
  if (formula(tex).errore) avvisa('La formula contiene un errore: nel testo la vedrai in rosso. Per correggerla, tocca un punto della formula e poi «Formula».', true);
  const inRiga = `$${tex.replace(/\s*\n\s*/g, ' ')}$`;
  if (gia) {
    const da = gia.index, fino = da + gia[0].length;
    if (d.get('f') === 'riga') return inserisci(inRiga, da, fino);
    if (gia[1] !== undefined) return inserisci(`$$${tex}$$`, da, fino);
    const prima = value.slice(0, da).trimEnd(), dopo = value.slice(fino).trimStart();
    return inserisci(`${prima ? '\n\n' : ''}$$${tex}$$\n${dopo ? '\n' : ''}`, prima.length, value.length - dopo.length);
  }
  if (d.get('f') === 'se') {
    if (a !== b) inserisci('', a, b);
    return blocco(`$$${tex}$$`);
  }
  inserisci((/[\p{L}\d$]$/u.test(value.slice(0, a)) ? ' ' : '') + inRiga + (/^[\p{L}\d$]/u.test(value.slice(b)) ? ' ' : ''), a, b);
}
async function domanda() {
  const rigaR = '<div class="risposta"><input type="checkbox" aria-label="È giusta"><input type="text" aria-label="Risposta" autocomplete="off"></div>';
  // se il cursore è dentro un test, la domanda si aggiunge a quello
  const prima = area_.value.slice(0, area_.selectionEnd), dopo = area_.value.slice(area_.selectionEnd);
  const recinti = prima.split('\n').filter((r) => /^```/.test(r));
  const dentro = recinti.length % 2 === 1 && /^```test\b/.test(recinti.at(-1)) && /^```\s*$/m.test(dopo);
  let righe = null;
  const d = await finestra(dentro ? 'Aggiungi una domanda' : 'Test di autovalutazione', (dentro ? '' : campo('Titolo del test', 'titolo', '', 'placeholder="Mettiti alla prova"')) + area('Domanda', 'q', '', 2, 'required') +
    `<fieldset class="gruppo"><legend>Risposte</legend><p class="aiuto">Spunta quelle giuste. Senza risposte, la domanda è aperta.</p><div class="lista">${rigaR.repeat(3)}</div><button type="button" class="secondario piu">Aggiungi una risposta</button></fieldset>` +
    area('Spiegazione', 'perche', '', 2, '', 'Compare quando la risposta è giusta. Nelle domande aperte è la risposta con cui confrontarsi.'), {
    apri: (f) => {
      const lista = $('.lista', f);
      $('.piu', f).onclick = () => lista.insertAdjacentHTML('beforeend', rigaR);
      $('form', f).addEventListener('submit', () => { righe = $$('.risposta', f).map((r) => [r.firstChild.checked, r.lastChild.value.trim()]).filter((r) => r[1]); }, true);
    },
  });
  if (!d) return;
  const piatto = (s) => s.trim().replace(/\s*\n\s*/g, ' ');
  const testo = [`? ${piatto(d.get('q'))}`, ...righe.map(([g, t]) => `${g ? '+' : '-'} ${t}`), ...(d.get('perche').trim() ? [`! ${piatto(d.get('perche'))}`] : [])].join('\n');
  if (righe.length && !righe.some((r) => r[0])) avvisa('Nessuna risposta è segnata come giusta: metti un + al posto del - davanti a quella corretta.', true);
  if (!dentro) return blocco(`\`\`\`test${d.get('titolo').trim() ? ' ' + d.get('titolo').trim() : ''}\n${testo}\n\`\`\``);
  const fine = prima.length + dopo.search(/^```\s*$/m);
  const corpo = area_.value.slice(0, fine).trimEnd();
  inserisci(`\n\n${testo}\n`, corpo.length, fine);
}
async function riquadro() {
  const scelto = area_.value.slice(area_.selectionStart, area_.selectionEnd);
  const d = await finestra('Riquadro', `<label class="campo"><span>Tipo</span><select name="tipo"><option value="concetto">Concetto chiave</option><option value="attivita">Attività</option><option value="classe">In classe: consegna per la lezione</option><option value="casa">A casa: non compare nella vista per la classe</option></select></label>${campo('Titolo', 'titolo')}${area('Testo', 'testo', scelto, 5, 'required')}`);
  if (d) blocco(`::: ${d.get('tipo')}${d.get('titolo').trim() ? ' ' + d.get('titolo').trim() : ''}\n${d.get('testo').trim()}\n:::`);
}

/* ---------- Pubblicazione ---------- */
function scarica(nome, testo) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([testo], { type: 'text/plain' })), download: nome });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const occupa = (si) => $$('#pubblica, #elimina').forEach((b) => {
  b.disabled = si;
  if (b.id !== 'pubblica') return;
  if (si) { b.dataset.testo = b.textContent; b.textContent = 'Pubblico…'; }
  else b.textContent = b.dataset.testo || 'Pubblica';
});

/** Dice che cosa è uscito e che cosa resta: «Pubblica» manda solo la lezione aperta */
function esito(lezioni, soloBozze, testi) {
  const nomi = (l) => l.map((x) => `«${senzaSegni(x.titolo)}»`).join(', ');
  const fuori = lezioni.filter((l) => !l.bozza), bozze = lezioni.filter((l) => l.bozza);
  const restano = daPubblicare().map((id) => st.lezioni.get(id)).filter((l) => !lezioni.includes(l));
  const frasi = [];
  if (fuori.length) frasi.push(fuori.length === 1 ? `Hai pubblicato ${nomi(fuori)}.` : `Hai pubblicato ${fuori.length} lezioni.`);
  if (bozze.length) frasi.push(bozze.length === 1 ? `La bozza ${nomi(bozze)} è su GitHub, ma non è visibile sul sito.` : `${bozze.length} bozze sono su GitHub, ma non sono visibili sul sito.`);
  if (!lezioni.length) frasi.push(testi[BIB] && testi[SITO] ? 'Hai pubblicato la bibliografia e le impostazioni del sito.' : testi[BIB] ? 'Hai pubblicato la bibliografia.' : 'Hai pubblicato le impostazioni del sito.');
  if (!soloBozze) frasi.push('Il sito si aggiorna fra un paio di minuti.');
  if (restano.length) frasi.push(restano.length === 1 ? `Resta da pubblicare ${nomi(restano)}.` : `Restano da pubblicare altre ${restano.length} lezioni.`);
  return frasi.join(' ');
}

/** Pubblica in un solo commit le lezioni indicate, le loro immagini, i PDF e le novità di bibliografia e sito */
async function manda(...ids) {
  salvaAdesso();
  if (palestra) {
    await finestra('Qui finisce la prova', '<p>Nel tuo sito, a questo punto, Oto manderebbe tutto in rete e dopo un paio di minuti gli studenti vedrebbero la nuova versione.</p><p>Per vedere il risultato adesso, chiudi questa finestra e tocca «Anteprima».</p>', { conferma: '', annulla: 'Ho capito' });
    return;
  }
  const lezioni = ids.map((id) => st.lezioni.get(id)).filter(Boolean);
  // Una bozza mai uscita non cambia il sito: si salva su GitHub senza ricostruirlo,
  // perché non cambierebbe niente.
  const soloBozze = lezioni.length > 0 && lezioni.every((l) => l.bozza && !l.inRete);
  const scrivi = [], noti = {}, testi = {}, immagini = new Set();
  const aggiungi = (via, testo) => { scrivi.push({ path: via, contents: base64(testo) }); noti[via] = st.oid[via] || null; testi[via] = testo; };
  for (const l of lezioni) {
    aggiungi(`${CARTELLA}${l.id}.md`, scriviLezione(l));
    for (const [nome, url] of st.immagini) if (l.testo.includes(`(${nome}`) && !immagini.has(nome)) {
      immagini.add(nome);
      scrivi.push({ path: `public/${cartellaDi(nome)}/${nome}`, contents: url.slice(url.indexOf(',') + 1) });
    }
  }
  if (st.bibSporca) aggiungi(BIB, st.bibTesto);
  if (st.sitoSporco && !soloBozze) {
    aggiungi(SITO, JSON.stringify(st.sito, null, 2) + '\n');
    const nome = st.sito.immagine, url = st.immagini.get(nome);
    if (url && !immagini.has(nome)) {
      immagini.add(nome);
      scrivi.push({ path: `public/immagini/${nome}`, contents: url.slice(url.indexOf(',') + 1) });
    }
  }
  if (!scrivi.length) return avvisa('Non c\'è niente da pubblicare.');
  const messaggio = (soloBozze ? '[skip ci] ' : '') + (lezioni.length > 1 ? `Lezioni: ${lezioni.map((l) => senzaSegni(l.titolo)).join(', ')}` : lezioni.length ? `Lezione: ${senzaSegni(lezioni[0].titolo)}` : st.bibSporca ? 'Bibliografia' : 'Impostazioni del sito');
  occupa(true);
  try {
    let cambiati = await pubblica(st.conto, { messaggio, scrivi, noti });
    if (cambiati.length) {
      const si = await chiediConferma('Modificato altrove', `Da quando hai iniziato, qualcuno (forse tu, da un altro dispositivo) ha cambiato ${cambiati.map((c) => `<code>${esc(c.split('/').pop())}</code>`).join(', ')}. Se continui, la tua versione prende il posto di quella. La precedente resta nella cronologia di GitHub.`, 'Pubblica la mia');
      if (!si) return;
      await pubblica(st.conto, { messaggio, scrivi, noti, forza: true });
    }
    for (const [v, t] of Object.entries(testi)) st.oid[v] = await impronta(t);
    for (const l of lezioni) {
      l.inRete = !l.bozza;
      // se nel frattempo si è continuato a scrivere, le ultime modifiche restano da pubblicare
      if (scriviLezione(l) === testi[`${CARTELLA}${l.id}.md`]) { l.sporca = l.nuova = false; if (daSalvare === l.id) daSalvare = null; scorda('lez:' + l.id); }
      else segnaSporca(l.id);
    }
    if (testi[BIB]) { st.bibSporca = false; scorda('bib'); }
    // come per le lezioni: ciò che è cambiato durante l'invio resta da pubblicare
    if (testi[SITO]) { if (JSON.stringify(st.sito, null, 2) + '\n' === testi[SITO]) { st.sitoSporco = false; scorda('sito'); } else toccaSito(); }
    immagini.forEach((n) => scorda('img:' + n)); // restano in memoria per l'anteprima finché la pagina è aperta
    if (!st.id && lezioni.length) vediLezioni();
    avvisa(esito(lezioni, soloBozze, testi));
  } catch (e) { avvisa(e.message, true); }
  finally { occupa(false); }
}
async function elimina(id) {
  const l = st.lezioni.get(id), via = `${CARTELLA}${id}.md`;
  if (!(await chiediConferma('Eliminare la lezione?', `«${esc(senzaSegni(l.titolo))}» sparirà dal sito. ${st.oid[via] ? 'La troverai ancora nella cronologia di GitHub.' : 'Non è mai stata pubblicata: non potrai recuperarla.'}`, 'Elimina'))) return;
  if (st.conto && st.oid[via]) {
    occupa(true);
    try { await pubblica(st.conto, { messaggio: `Elimina la lezione: ${senzaSegni(l.titolo)}`, togli: [via], noti: { [via]: st.oid[via] }, forza: true }); }
    catch (e) { occupa(false); return avvisa(e.message, true); }
    delete st.oid[via];
  }
  daSalvare = null;
  st.lezioni.delete(id);
  st.sito.home = st.sito.home.filter((x) => x !== id); // sul sito un nome senza lezione è ignorato
  scorda('lez:' + id);
  vai('lezioni');
  avvisa('Lezione eliminata.');
}

/* ---------- Bibliografia ---------- */
function cambiaBib(testo) {
  st.bibTesto = testo;
  st.bib = archivio(testo);
  st.bibSporca = true;
  conserva('bib', { testo, oid: st.oid[BIB] });
}
function vediBib() {
  vista.innerHTML = `${avvisoProva()}<div class="testa-vista"><h1>Bibliografia</h1><button type="button" class="pulsante" id="pubblica">Pubblica</button></div>
    <p><button type="button" class="secondario" id="piu">Aggiungi un'opera</button> <button type="button" class="secondario" id="incolla">Incolla BibTeX</button></p>
    <ul class="righe">${[...st.bib.values()].map((v) => `<li><button type="button" data-k="${esc(v.chiave)}">${formatta(v).replace(/<\/?a\b[^>]*>/g, '')}<small>@${esc(v.chiave)}</small></button></li>`).join('')}</ul>`;
  $('#pubblica').onclick = () => manda();
  $('#piu').onclick = async () => { if (await modificaVoce()) vediBib(); };
  $('#incolla').onclick = async () => {
    const d = await finestra('Incolla BibTeX', area('Voci', 'b', '', 9, 'required', 'Da Zotero, da un catalogo o da Google Scholar. Se una chiave esiste già, la voce nuova prende il suo posto.'), { conferma: 'Aggiungi' });
    if (!d) return;
    const nuove = leggiBib(d.get('b'));
    if (!nuove.length) return avvisa('Non trovo voci BibTeX in questo testo.', true);
    for (const v of nuove) mettiVoce(v, v.chiave);
    vediBib();
    avvisa(nuove.length === 1 ? 'Aggiunta un\'opera.' : `Aggiunte ${nuove.length} opere.`);
  };
  $$('[data-k]', vista).forEach((b) => (b.onclick = async () => { if (await modificaVoce(b.dataset.k)) vediBib(); }));
}
function mettiVoce(voce, vecchia) {
  const t = st.bibTesto, v = vecchia && leggiBib(t).find((x) => x.chiave === vecchia);
  cambiaBib(v ? t.slice(0, v.inizio) + scriviVoce(voce) + t.slice(v.fine) : `${t.trimEnd()}\n\n${scriviVoce(voce)}\n`.trimStart());
}
const TIPI = { book: 'Libro', article: 'Articolo di rivista', incollection: 'Saggio in un volume', online: 'Pagina web' };
const CAMPI = {
  author: ['Autori', 'Cognome, Nome. Se sono più d\'uno, separali con «and».'], title: ['Titolo'], editor: ['A cura di', 'Cognome, Nome'], translator: ['Traduzione di', 'Cognome, Nome'],
  booktitle: ['Titolo del volume'], journal: ['Rivista'], volume: ['Volume'], number: ['Numero'], publisher: ['Editore'], address: ['Città'], year: ['Anno'], origyear: ['Anno dell\'edizione originale'], pages: ['Pagine'], url: ['Indirizzo web'],
};
const PER_TIPO = {
  book: ['author', 'title', 'editor', 'translator', 'publisher', 'address', 'year', 'origyear'],
  article: ['author', 'title', 'journal', 'volume', 'number', 'year', 'pages', 'url'],
  incollection: ['author', 'title', 'booktitle', 'editor', 'publisher', 'address', 'year', 'pages'],
  online: ['author', 'title', 'year', 'url'],
};
async function modificaVoce(chiave) {
  const v = chiave ? leggiBib(st.bibTesto).find((x) => x.chiave === chiave) : { tipo: 'book', campi: {} };
  const valori = { ...v.campi, journal: v.campi.journal || v.campi.journaltitle, address: v.campi.address || v.campi.location, year: v.campi.year || v.campi.date?.slice(0, 4) };
  const d = await finestra(chiave ? 'Modifica l\'opera' : 'Aggiungi un\'opera', `<label class="campo"><span>Tipo</span><select name="tipo">${Object.entries({ ...TIPI, ...(TIPI[v.tipo] ? {} : { [v.tipo]: v.tipo }) }).map(([k, n]) => `<option value="${esc(k)}" ${k === v.tipo ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    ${Object.entries(CAMPI).map(([k, [n, a = '']]) => campo(n, k, valori[k] || '', `autocomplete="off" ${k === 'title' ? 'required' : ''}`, a)).join('')}
    ${campo('Chiave', 'chiave', chiave || '', 'pattern="[\\p{L}\\d_][\\p{L}\\d_:\\-]*" autocapitalize="off" autocomplete="off"', 'Si richiama nel testo con @. Se la lasci vuota la creo io.')}
    ${chiave ? '<button type="button" class="secondario pericolo" data-togli>Togli dalla bibliografia</button>' : ''}`, {
    conferma: 'Salva',
    apri: (f, chiudi) => {
      const adatta = () => { const t = $('select', f).value; for (const k of Object.keys(CAMPI)) { const c = $(`[name=${k}]`, f); c.closest('.campo').hidden = !(PER_TIPO[t] || PER_TIPO.book).includes(k) && !c.value; } };
      $('select', f).onchange = adatta;
      adatta();
      const t = $('[data-togli]', f);
      if (t) t.onclick = () => chiudi({ togli: true });
    },
  });
  if (!d) return null;
  if (d.togli) {
    const usi = [...st.lezioni.values(), { titolo: 'Info', testo: st.sito.info || '' }].filter((l) => new RegExp(`@${chiave.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d_])`, 'u').test(l.testo) || l.approfondimenti?.some((a) => a.opera === chiave));
    if (usi.length && !(await chiediConferma('È citata', `Quest'opera è citata in ${usi.map((l) => `«${esc(senzaSegni(l.titolo))}»`).join(', ')}. Se la togli, quei riferimenti resteranno vuoti.`, 'Togli comunque'))) return null;
    cambiaBib((st.bibTesto.slice(0, v.inizio).trimEnd() + '\n\n' + st.bibTesto.slice(v.fine).trimStart()).trim() + '\n');
    return true;
  }
  const campi = { ...v.campi };
  for (const k of ['journaltitle', 'location', 'date']) delete campi[k];
  for (const k of Object.keys(CAMPI)) campi[k] = d.get(k).trim();
  let k = d.get('chiave').trim();
  if (!k) k = proponiChiave(campi, new Set(st.bib.keys()));
  if (k !== chiave && st.bib.has(k)) { avvisa(`La chiave @${k} è già usata da un'altra opera.`, true); return null; }
  mettiVoce({ tipo: d.get('tipo'), chiave: k, campi }, chiave);
  if (chiave && k !== chiave) avvisa(`Nei testi già scritti sostituisci @${chiave} con @${k}.`);
  return k;
}

/* ---------- Sito e percorsi ---------- */
async function immagineHome() {
  const s = st.sito;
  const d = await finestra('Immagine della home', `${campo('File', 'file', '', 'type="file" accept="image/*" required')}${campo('Descrizione', 'alt', '', 'required', 'Per chi non può vederla. Per esempio: La facciata della scuola.')}`);
  if (!d || !d.get('file')?.size) return;
  let img;
  try { img = await riduci(d.get('file')); } catch { return avvisa('Non riesco a leggere questa immagine. Prova con un file JPG o PNG.', true); }
  scartaImmagineHome();
  s.immagine = `home-${Date.now().toString(36)}.${img.est}`;
  s.immagineAlt = d.get('alt').trim();
  st.immagini.set(s.immagine, img.url);
  conserva('img:' + s.immagine, img.url);
  toccaSito();
  vediSito();
}
/** Toglie da questo dispositivo l'immagine non ancora pubblicata, se c'è */
function scartaImmagineHome() {
  if (st.immagini.delete(st.sito.immagine)) scorda('img:' + st.sito.immagine);
  st.sito.immagine = st.sito.immagineAlt = '';
}
function vediRisorse() {
  const a = st.sito.risorse ||= [], dove = $('#risorse');
  if (!dove) return;
  dove.innerHTML = `${righeAppro(a, nomeSito)}<p><button type="button" class="secondario" data-n="sito">Aggiungi un sito</button></p>`;
  dove.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) toccaAppro(b, a, () => { toccaSito(); vediRisorse(); }, ['Descrizione', 'Facoltativa: una o due righe su che cosa si trova nel sito.']);
  };
}
function vediSito() {
  const s = st.sito;
  const tocca = toccaSito;
  const gia = (k) => [...new Set(s.percorsi.map((p) => p[k]).filter(Boolean))].map((x) => `<option value="${esc(x)}">`).join('');
  vista.innerHTML = `${avvisoProva()}<div class="testa-vista"><h1>Sito</h1><button type="button" class="pulsante" id="pubblica">Pubblica</button></div><div class="stretta">
    ${campo('Titolo', 'titolo', s.titolo, '', 'Compare in grande nella home e nella scheda del browser.')}${area('Sottotitolo', 'descrizione', s.descrizione, 2, '', 'Compare sotto il titolo, nella home. Per esempio: Sito di Antonio Vigilante.')}${campo('Docente', 'docente', s.docente, '', 'Compare in fondo a ogni pagina. Puoi lasciarlo vuoto.')}${campo('Nome nell\'intestazione', 'intestazione', s.intestazione || '', '', 'Compare in alto a sinistra in ogni pagina: per esempio il tuo nome, o un titolo più breve. Se lo lasci vuoto, si legge il titolo.')}
    <h2>Immagine e scuola</h2><p class="aiuto">Compaiono nella home, a destra del titolo; sul telefono, sotto. Puoi lasciare tutto vuoto.</p>
    ${s.immagine ? `<img class="immagine-home" src="${esc(risolvi(s.immagine))}" alt="${esc(s.immagineAlt || '')}">${campo('Descrizione dell\'immagine', 'immagineAlt', s.immagineAlt || '', '', 'Per chi non può vederla.')}` : ''}
    <p><button type="button" class="secondario" id="immagine-home">${s.immagine ? 'Cambia immagine' : 'Aggiungi un\'immagine'}</button>${s.immagine ? ' <button type="button" class="secondario pericolo" id="togli-immagine">Togli</button>' : ''}</p>
    ${campo('Scuola', 'scuola', s.scuola || '', '', 'Per esempio: Liceo Statale Maria Montessori, Roma.')}${campo('Sito della scuola', 'sitoScuola', s.sitoScuola || '', 'inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://"', 'Facoltativo: il nome della scuola diventa un collegamento.')}
    <h2>Info</h2><p class="aiuto">La pagina con le informazioni generali: chi sei, a chi serve il sito, come contattarti.</p>
    ${area('Testo della pagina', 'info', s.info || '', 8, '', 'Una riga vuota separa i paragrafi. «## » all\'inizio della riga fa un titolo, «- » un elenco; un collegamento si scrive [testo](https://…).')}
    <p><button type="button" class="secondario" id="vedi-info">Anteprima</button></p>
    <h2>Risorse</h2><p class="aiuto">La pagina con i collegamenti ad altri siti.</p><div id="risorse"></div>
    <h2>In home</h2><p class="aiuto">Le lezioni su cui stai lavorando con le classi. Le altre restano nel menu «Lezioni».</p>
    <div id="in-home">${s.percorsi.map((p) => [...st.lezioni.values()].filter((l) => l.percorso === p.id).sort((a, b) => a.ordine - b.ordine).map((l) =>
      `<label class="spunta"><input type="checkbox" value="${esc(l.id)}" ${s.home.includes(l.id) ? 'checked' : ''}><span>${rendiRiga(l.titolo)}<small>${esc([p.titolo, p.classe].filter(Boolean).join(', '))}${l.bozza ? ', bozza' : ''}</small></span></label>`).join('')).join('')}</div>
    <datalist id="classi">${gia('classe')}</datalist><datalist id="discipline">${gia('disciplina')}</datalist>
    <h2>Percorsi</h2><p class="aiuto">Ogni percorso raccoglie una serie di lezioni, ha un colore e una pagina sua. Classe e disciplina ordinano il menu: scrivile sempre allo stesso modo.</p>
    ${s.percorsi.map((p, i) => `<fieldset class="percorso-mod" data-i="${i}" data-colore="${esc(p.colore)}">${campo('Titolo', 'titolo', p.titolo)}
      <div class="due">${campo('Classe', 'classe', p.classe || '', 'list="classi" autocomplete="off"')}${campo('Disciplina', 'disciplina', p.disciplina || '', 'list="discipline" autocomplete="off"')}<label class="campo"><span>Colore</span><select name="colore">${Object.entries(COLORI).map(([k, n]) => `<option value="${k}" ${k === p.colore ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      ${area('Descrizione', 'descrizione', p.descrizione || '', 2)}
      <button type="button" class="secondario" data-su ${i ? '' : 'disabled'}>Sposta in alto</button> <button type="button" class="secondario pericolo" data-via>Togli</button></fieldset>`).join('')}
    <button type="button" class="secondario" id="altro">Aggiungi un percorso</button></div>`;
  $('#pubblica').onclick = () => manda();
  $('#vedi-info').onclick = () => finestra('Info', `<div class="prosa">${rendi(s.info || '', { bib: st.bib, risolvi }).html || '<p class="aiuto">La pagina è ancora vuota.</p>'}</div>`, { conferma: '', annulla: 'Chiudi' });
  vediRisorse();
  $('#immagine-home').onclick = immagineHome;
  if (s.immagine) $('#togli-immagine').onclick = () => { scartaImmagineHome(); tocca(); vediSito(); };
  $('.stretta').oninput = (e) => {
    if (e.target.closest('#in-home')) return mettiInHome(e.target.value, e.target.checked);
    const f = e.target.closest('[data-i]');
    (f ? s.percorsi[f.dataset.i] : s)[e.target.name] = e.target.value;
    if (e.target.name === 'colore') f.dataset.colore = e.target.value;
    tocca();
  };
  $('#altro').onclick = async () => {
    const d = await finestra('Nuovo percorso', campo('Titolo', 't', '', 'required'), { conferma: 'Aggiungi' });
    if (!d || !d.get('t').trim()) return;
    let id = slug(d.get('t'));
    while (s.percorsi.some((p) => p.id === id)) id += '-2';
    const usati = s.percorsi.map((p) => p.colore);
    s.percorsi.push({ id, titolo: d.get('t').trim(), classe: '', disciplina: '', descrizione: '', colore: Object.keys(COLORI).find((c) => !usati.includes(c)) || 'giallo' });
    tocca();
    vediSito();
  };
  $$('[data-su]').forEach((b) => (b.onclick = () => { const i = +b.closest('[data-i]').dataset.i; s.percorsi.splice(i - 1, 0, ...s.percorsi.splice(i, 1)); tocca(); vediSito(); }));
  $$('[data-via]').forEach((b) => (b.onclick = async () => {
    const i = +b.closest('[data-i]').dataset.i, n = [...st.lezioni.values()].filter((l) => l.percorso === s.percorsi[i].id).length;
    if (n && !(await chiediConferma('Togliere il percorso?', `Contiene ${n === 1 ? 'una lezione, che passerà' : `${n} lezioni, che passeranno`} sotto «Altre lezioni».`, 'Togli'))) return;
    s.percorsi.splice(i, 1);
    tocca();
    vediSito();
  }));
}

/* ---------- Collegamento ---------- */
function vediCollega() {
  if (st.conto) {
    vista.innerHTML = `<div class="stretta"><h1>GitHub</h1><p>Collegato a <a href="https://github.com/${esc(st.conto.repo)}" rel="noopener">${esc(st.conto.repo)}</a>.</p>
      <p class="aiuto">Il token è conservato solo in questo browser. Se perdi il telefono, revocalo da GitHub: Settings, Developer settings, Personal access tokens.</p>
      <p><button type="button" class="secondario" id="ricarica">Ricarica da GitHub</button> <button type="button" class="secondario pericolo" id="scollega">Scollega</button></p></div>`;
    $('#ricarica').onclick = avvia;
    $('#scollega').onclick = async () => {
      if (!(await chiediConferma('Scollegare questo dispositivo?', 'Le modifiche non ancora pubblicate restano qui e le ritrovi quando ti ricolleghi.', 'Scollega'))) return;
      conto.scrivi(null);
      st.conto = null;
      avvia();
    };
    return;
  }
  vista.innerHTML = `<div class="stretta"><h1>Collega GitHub</h1><p>Questa pagina serve a chi cura il sito. Per aprire l'editor, collegalo a GitHub.</p><p>Si fa una volta sola per ogni dispositivo. Serve un token, cioè una chiave che permette a questa pagina di scrivere soltanto nel repository del tuo sito.</p>
    <ol class="passi"><li><a href="https://github.com/settings/personal-access-tokens/new?name=Oto&contents=write&expires_in=366${radice.dataset.repo ? `&target_name=${encodeURIComponent(radice.dataset.repo.split('/')[0])}` : ''}" target="_blank" rel="noopener">Apri la pagina di GitHub per creare un token</a>. Nome, scadenza e permesso sono già compilati: il token dura un anno.</li>
    <li>In «Repository access» scegli «Only select repositories» e seleziona ${radice.dataset.repo ? `<b>${esc(radice.dataset.repo.split('/')[1])}</b>` : 'il repository del sito'}.</li>
    <li>Più in basso, in «Permissions», controlla che «Contents» sia su «Read and write».</li><li>Tocca «Generate token», copia il codice che compare e incollalo qui sotto. GitHub lo mostra una volta sola.</li></ol>
    <form>${campo('Repository', 'repo', radice.dataset.repo, 'required placeholder="utente/repository" autocapitalize="off" autocorrect="off" spellcheck="false"')}${campo('Token', 'token', '', 'type="password" required autocomplete="off"', 'Resta in questo browser e viene inviato solo a GitHub.')}<button class="pulsante">Collega</button></form></div>`;
  $('form', vista).onsubmit = async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const repo = d.get('repo').trim().replace(/^https?:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return avvisa('Scrivi il repository nella forma utente/repository.', true);
    const c = { repo, token: d.get('token').trim() };
    const b = $('.pulsante', e.target);
    b.disabled = true;
    b.textContent = 'Controllo…';
    try { await carica(c); await provaScrittura(c); }
    catch (x) { b.disabled = false; b.textContent = 'Collega'; return avvisa(x.message, true); }
    conto.scrivi(c);
    st.conto = c;
    await avvia();
    avvisa('Collegato.');
  };
}

avvia();
