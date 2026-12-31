// Prepara la lezione per la stampa, da cui il browser ricava anche il PDF: ciò che sullo schermo
// risponde al tocco deve restare leggibile sulla carta. Lo stile è in fondo a sito.css.
const crea = (nome, classe, testo = '') => Object.assign(document.createElement(nome), { className: classe, textContent: testo });
const lettera = (i) => String.fromCharCode(65 + i);

function video(prosa) {
  for (const f of prosa.querySelectorAll('.video')) {
    const url = `https://youtu.be/${f.dataset.video}${+f.dataset.da ? `?t=${f.dataset.da}` : ''}`;
    const p = crea('p', 'stampa');
    const a = crea('a', '', url);
    a.href = url;
    p.append(crea('strong', '', /^video/i.test(f.dataset.titolo) ? f.dataset.titolo : `Video: ${f.dataset.titolo}`), document.createElement('br'), a);
    f.append(p);
  }
}

function soluzioni(prosa) {
  const s = crea('section', 'stampa soluzioni');
  for (const t of prosa.querySelectorAll('.test')) {
    const ol = crea('ol', '');
    [...t.querySelectorAll('.domanda')].forEach((d, i) => {
      const spiega = d.querySelector('.spiegazione');
      const giuste = [...d.querySelectorAll('label')].map((l, k) => [l, k]).filter(([, k]) => d.dataset.giuste[k] === '1');
      if (!giuste.length && !spiega) return;
      const li = crea('li', '');
      li.value = i + 1;
      for (const [l, k] of giuste) {
        const p = crea('p', '');
        p.append(crea('strong', '', `${lettera(k)}. `), ...l.querySelector('span').cloneNode(true).childNodes);
        li.append(p);
      }
      if (spiega) li.append(...spiega.cloneNode(true).childNodes);
      ol.append(li);
    });
    if (ol.children.length) s.append(crea('h3', '', t.querySelector('.titolo').textContent), ol);
  }
  if (!s.children.length) return;
  s.prepend(crea('h2', '', 'Soluzioni'));
  prosa.append(s);
}

/** Si può ripetere: ogni volta rifà le parti che si vedono solo sulla carta */
function prepara(prosa) {
  prosa.querySelectorAll('.stampa').forEach((n) => n.remove());
  prosa.querySelectorAll('img[loading]').forEach((i) => (i.loading = 'eager'));
  video(prosa);
  for (const t of prosa.querySelectorAll('.domanda textarea')) t.after(crea('div', 'stampa risposta-scritta', t.value.trim()));
  for (const a of prosa.querySelectorAll('a[href^="http"]')) {
    if (!a.closest('.video') && a.textContent.trim() !== a.getAttribute('href')) a.dataset.indirizzo = a.getAttribute('href');
  }
  for (const a of prosa.querySelectorAll('a.documento')) a.dataset.indirizzo = a.href; // completo del nome del sito
  soluzioni(prosa);
  document.querySelector('.provenienza span').textContent = location.origin + location.pathname;
}

export function stampa(prosa, pulsante) {
  const html = document.documentElement;
  let inClasse = false;
  addEventListener('beforeprint', () => {
    prepara(prosa);
    // dalla vista per la classe uscirebbe una sezione sola
    inClasse ||= html.classList.contains('in-classe');
    html.classList.remove('in-classe');
  });
  addEventListener('afterprint', () => { if (inClasse) html.classList.add('in-classe'); inClasse = false; });
  pulsante.addEventListener('click', async () => {
    prepara(prosa);
    // le immagini più in basso si caricano solo scorrendo: qui si aspettano, ma non per sempre
    const mancano = [...prosa.querySelectorAll('img')].filter((i) => !i.complete);
    if (mancano.length) {
      pulsante.disabled = true;
      await Promise.race([Promise.allSettled(mancano.map((i) => i.decode())), new Promise((ok) => setTimeout(ok, 5000))]);
      pulsante.disabled = false;
    }
    print();
  });
}
