// Ciò che risponde al tocco dentro una lezione: test, mappe, video, riferimenti.
// Usato dalle pagine del sito e dall'anteprima dell'editor.
const memoria = {
  leggi: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  scrivi: (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigazione privata */ } },
};

function correggi(d) {
  const giuste = d.dataset.giuste;
  const righe = [...d.querySelectorAll('label')];
  const scelte = righe.map((r) => (r.firstChild.checked ? 1 : 0)).join('');
  const bene = scelte === giuste;
  const mancano = [...giuste].some((g, i) => g === '1' && scelte[i] === '0');
  const sbagli = [...giuste].some((g, i) => g === '0' && scelte[i] === '1');
  righe.forEach((r, i) => {
    r.classList.toggle('si', scelte[i] === '1' && giuste[i] === '1');
    r.classList.toggle('no', scelte[i] === '1' && giuste[i] === '0');
  });
  d.dataset.primo ??= bene ? 1 : 0;
  d.querySelector('.esito').textContent = bene ? 'Esatto.' : !sbagli && mancano ? 'Fin qui è giusto, ma manca almeno una risposta.' : 'Non è così. Cambia risposta e riprova.';
  const s = d.querySelector('.spiegazione');
  if (s && bene) s.hidden = false;
  d.querySelector('.controlla').disabled = true;
  if (bene) d.dataset.fatta = 1;
  risultato(d.closest('.test'));
}
const chiave = (f) => `test:${location.pathname}:${f.dataset.test}`;
function risultato(f) {
  const tutte = [...f.querySelectorAll('.domanda:not(.aperta)')];
  if (!tutte.length || !tutte.every((d) => d.dataset.fatta)) return;
  const punti = tutte.filter((d) => d.dataset.primo === '1').length;
  const testo = `${punti} su ${tutte.length} al primo tentativo`;
  f.querySelector('.risultato').textContent = punti === tutte.length ? `${testo}. Tutto giusto.` : `${testo}. Rileggi la spiegazione delle altre e riprova tra qualche giorno.`;
  memoria.scrivi(chiave(f), testo);
}

function lente(contenuto, classi) {
  let d = document.getElementById('lente');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'lente';
    d.innerHTML = '<button type="button" class="pulsante chiudi">Chiudi</button><div></div>';
    d.querySelector('button').onclick = () => d.close();
    document.body.append(d);
  }
  d.dataset.colore = contenuto.closest('[data-colore]')?.dataset.colore || '';
  const tela = d.lastElementChild;
  tela.className = `tela ${classi}`;
  tela.replaceChildren(contenuto.cloneNode(true));
  d.showModal();
}

function scheda(rif) {
  const voce = document.getElementById(rif.getAttribute('href').slice(1));
  if (!voce) return false;
  let s = document.getElementById('scheda');
  if (!s) {
    s = document.createElement('div');
    s.id = 'scheda';
    s.popover = 'auto';
    document.body.append(s);
  }
  if (!s.showPopover) return false;
  s.innerHTML = voce.querySelector('.voce').innerHTML;
  s.style.left = '16px';
  s.style.top = '0';
  s.showPopover();
  const r = rif.getBoundingClientRect(), b = s.getBoundingClientRect();
  s.style.left = `${Math.max(16, Math.min(r.left, innerWidth - b.width - 16))}px`;
  s.style.top = `${r.bottom + b.height + 12 < innerHeight ? r.bottom + 8 : Math.max(8, r.top - b.height - 8)}px`;
  return true;
}

export function attiva(radice) {
  radice.addEventListener('submit', (e) => e.target.matches('.test') && e.preventDefault());
  radice.addEventListener('change', (e) => {
    const d = e.target.closest('.domanda');
    if (!d || !e.target.matches('input')) return;
    d.querySelector('.controlla').disabled = !d.querySelector(':checked');
    d.querySelector('.esito').textContent = '';
    d.querySelectorAll('label').forEach((l) => l.classList.remove('si', 'no'));
  });
  radice.addEventListener('click', (e) => {
    const t = e.target;
    const c = t.closest('.controlla');
    if (c) {
      const d = c.closest('.domanda');
      if (d.matches('.aperta')) { d.querySelector('.spiegazione').hidden = false; c.hidden = true; }
      else correggi(d);
      return;
    }
    const v = t.closest('.video a');
    if (v?.parentElement.dataset.video && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const f = v.parentElement;
      const i = document.createElement('iframe');
      i.src = `https://www.youtube-nocookie.com/embed/${f.dataset.video}?autoplay=1&rel=0&start=${f.dataset.da}`;
      i.title = f.dataset.titolo;
      i.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      i.allowFullscreen = true;
      i.referrerPolicy = 'strict-origin-when-cross-origin';
      v.replaceWith(i);
      return;
    }
    if (t.closest('.ingrandisci')) return lente(t.closest('.mappa').querySelector('.mentale, .scorri'), 'mappa');
    if (t.closest('.ingrandibile')) return lente(t.closest('.ingrandibile').firstElementChild, '');
    const r = t.closest('a.rif');
    if (r && scheda(r)) e.preventDefault();
  });
}

// Le mappe si aprono e chiudono anche dentro l'ingrandimento
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('.apri');
  if (a) a.setAttribute('aria-expanded', a.getAttribute('aria-expanded') !== 'true');
});

export function ricorda(radice) {
  radice.querySelectorAll('.test').forEach((f) => {
    const p = memoria.leggi(chiave(f));
    if (p) f.querySelector('.risultato').textContent = `L'ultima volta: ${p}.`;
  });
}
