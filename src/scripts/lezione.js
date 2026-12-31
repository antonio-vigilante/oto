import { attiva, ricorda } from './interattivi.js';
import { stampa } from './stampa.js';

const html = document.documentElement;
const prosa = document.querySelector('.prosa');
attiva(document.querySelector('.corpo'));
ricorda(prosa);
stampa(prosa, document.querySelector('.salva-pdf'));

/* Una sezione per ogni titolo di secondo livello */
let dia = null;
for (const n of [...prosa.childNodes]) {
  if (n.nodeType === 1 && n.matches('.note, .opere, .vicine')) { dia = null; continue; }
  if (n.nodeType === 1 && n.matches('.approfondimenti')) { n.classList.add('dia'); dia = null; continue; }
  if (!dia || n.nodeName === 'H2') {
    if (n.nodeType !== 1) continue;
    dia = document.createElement('section');
    dia.className = 'dia';
    n.before(dia);
  }
  dia.append(n);
}

/* Indice: aperto sugli schermi larghi, segue la lettura */
const indice = document.querySelector('.indice');
if (indice) {
  const largo = matchMedia('(min-width: 62rem)');
  const adatta = () => (indice.open = largo.matches);
  adatta();
  largo.addEventListener('change', adatta);
  const voci = new Map([...indice.querySelectorAll('a')].map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
  const titoli = [...prosa.querySelectorAll('h2[id]')].filter((h) => voci.has(h.id));
  const segna = () => {
    let ora = null;
    for (const h of titoli) if (h.getBoundingClientRect().top < innerHeight * 0.35) ora = h;
    for (const [id, a] of voci) id === ora?.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  };
  addEventListener('scroll', segna, { passive: true });
  segna();
  indice.addEventListener('click', (e) => { if (e.target.closest('a') && !largo.matches) indice.open = false; });
}

/* In classe */
const testata = document.querySelector('.testata');
const regia = document.querySelector('.regia');
const [prima, dopo, esci] = regia.querySelectorAll('button');
const scritta = regia.querySelector('p');
const vuota = (d) => [...d.children].every((n) => n.matches('.riquadro.casa'));
const diapo = [testata, ...[...prosa.querySelectorAll('.dia')].filter((d) => !vuota(d))];
let ora = 0;

// di una formula si legge il codice: il suo HTML contiene il testo più volte
function titolo(d) {
  const h = d.querySelector('h1, h2')?.cloneNode(true);
  h?.querySelectorAll('.katex').forEach((k) => k.replaceWith(k.querySelector('annotation')?.textContent || ''));
  return h?.textContent || '';
}
function mostra(i) {
  ora = Math.max(0, Math.min(i, diapo.length - 1));
  diapo.forEach((d, k) => d.classList.toggle('ora', k === ora));
  diapo[ora].scrollTop = 0;
  prima.disabled = ora === 0;
  dopo.disabled = ora === diapo.length - 1;
  scritta.textContent = `${ora + 1} di ${diapo.length} · ${titolo(diapo[ora])}`;
  regia.style.setProperty('--quanto', `${((ora + 1) / diapo.length) * 100}%`);
}
function entra() {
  // comincia dalla sezione che si stava leggendo
  let i = 0;
  if (scrollY > testata.offsetHeight * 0.6) diapo.forEach((d, k) => { if (d.getBoundingClientRect().top < innerHeight * 0.4) i = k; });
  html.classList.add('in-classe');
  // le mappe partono chiuse, per aprirle un ramo alla volta
  prosa.querySelectorAll('.ramo .ramo > .apri').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  mostra(i);
  history.replaceState(null, '', '#in-classe');
  html.requestFullscreen?.().catch(() => {});
}
function lascia() {
  html.classList.remove('in-classe');
  prosa.querySelectorAll('.apri').forEach((b) => b.setAttribute('aria-expanded', 'true'));
  if (document.fullscreenElement) document.exitFullscreen();
  history.replaceState(null, '', location.pathname + location.search);
  (ora ? diapo[ora] : document.body).scrollIntoView();
}
document.querySelector('.proietta').addEventListener('click', entra);
prima.onclick = () => mostra(ora - 1);
dopo.onclick = () => mostra(ora + 1);
esci.onclick = lascia;
addEventListener('keydown', (e) => {
  if (!html.classList.contains('in-classe') || document.querySelector('dialog[open]') || e.target.matches?.('input, textarea')) return;
  if (['ArrowRight', 'PageDown'].includes(e.key)) mostra(ora + 1);
  else if (['ArrowLeft', 'PageUp'].includes(e.key)) mostra(ora - 1);
  else if (e.key === 'Escape') lascia();
  else return;
  e.preventDefault();
});
let tocco = null;
addEventListener('touchstart', (e) => { tocco = e.touches.length === 1 && !e.target.closest('.scorri, .mentale, .regia, textarea') ? e.touches[0] : null; }, { passive: true });
addEventListener('touchend', (e) => {
  if (!tocco || !html.classList.contains('in-classe') || document.querySelector('dialog[open]')) return;
  const dx = e.changedTouches[0].clientX - tocco.clientX, dy = e.changedTouches[0].clientY - tocco.clientY;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) mostra(ora + (dx < 0 ? 1 : -1));
});
if (location.hash === '#in-classe') entra();
