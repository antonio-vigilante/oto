import dagre from '@dagrejs/dagre';
import { esc } from './bib.js';

/* ---------- Mappa mentale: un elenco rientrato diventa un albero ---------- */

export function leggiAlbero(testo) {
  const righe = testo.replace(/\t/g, '  ').split('\n').filter((r) => r.trim());
  const nodi = righe.map((r) => ({
    rientro: r.match(/^ */)[0].length,
    testo: r.trim().replace(/^[-*+]\s+/, ''),
    figli: [],
  }));
  if (!nodi.length) return null;
  const radice = nodi[0];
  const pila = [radice];
  for (const n of nodi.slice(1)) {
    // la radice resta tale anche se le altre righe hanno il suo stesso rientro
    while (pila.length > 1 && pila.at(-1).rientro >= n.rientro) pila.pop();
    pila.at(-1).figli.push(n);
    pila.push(n);
  }
  return radice;
}

export function mappaMentale(testo, inline) {
  const radice = leggiAlbero(testo);
  if (!radice) return '<p class="avviso">La mappa è vuota.</p>';
  const nodo = (n, liv) => {
    const figli = n.figli.length
      ? `<button type="button" class="apri" aria-expanded="true" aria-label="Apri o chiudi: ${esc(n.testo)}"></button><ul>${n.figli.map((f) => `<li>${nodo(f, liv + 1)}</li>`).join('')}</ul>`
      : '';
    return `<div class="ramo" data-liv="${liv}"><span class="nodo">${inline(n.testo)}</span>${figli}</div>`;
  };
  return `<div class="mentale">${nodo(radice, 0)}</div>`;
}

/* ---------- Mappa concettuale: "A -> relazione -> B" ---------- */

export function leggiProposizioni(testo) {
  const frasi = [];
  const errori = [];
  for (const riga of testo.split('\n').map((r) => r.trim().replace(/^[-*]\s+(?=\S)/, '')).filter(Boolean)) {
    const p = riga.split(/\s*(?:-{1,2}>|→)\s*/).map((x) => x.trim());
    if (p.length === 2 && p[0] && p[1]) frasi.push([p[0], '', p[1]]);
    else if (p.length === 3 && p[0] && p[2]) frasi.push(p);
    else errori.push(riga);
  }
  return { frasi, errori };
}

// Stima della larghezza: basta a impaginare senza un browser
const STRETTE = /[iljtfrI.,;:'’!|() ]/;
const LARGHE = /[mwMWÀ-ÖØ-ÞA-Z@%—]/;
const largo = (s, corpo) => [...s].reduce((t, c) => t + (STRETTE.test(c) ? 0.33 : LARGHE.test(c) ? 0.74 : 0.56), 0) * corpo;

function aCapo(testo, max) {
  const righe = [''];
  for (const p of testo.split(/\s+/)) {
    const prova = righe.at(-1) ? righe.at(-1) + ' ' + p : p;
    if (prova.length > max && righe.at(-1)) righe.push(p);
    else righe[righe.length - 1] = prova;
  }
  return righe;
}

export function mappaConcettuale(testo) {
  const { frasi, errori } = leggiProposizioni(testo);
  const avviso = errori.length
    ? `<p class="avviso">Righe non riconosciute (usa «concetto -> relazione -> concetto»): ${errori.map(esc).join(' · ')}</p>` : '';
  if (!frasi.length) return avviso || '<p class="avviso">La mappa è vuota.</p>';

  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: 'TB', nodesep: 26, ranksep: 34, edgesep: 14, marginx: 6, marginy: 6 });
  g.setDefaultEdgeLabel(() => ({}));
  const CN = 16, CE = 14;
  const arrivi = new Set(frasi.map((f) => f[2].toLowerCase()));
  const id = (t) => t.toLowerCase();
  for (const [a, , b] of frasi)
    for (const t of [a, b])
      if (!g.hasNode(id(t))) {
        const righe = aCapo(t, 20);
        g.setNode(id(t), {
          righe, capo: !arrivi.has(id(t)),
          width: Math.max(...righe.map((r) => largo(r, CN))) * 1.04 + 30,
          height: righe.length * CN * 1.25 + 18,
        });
      }
  frasi.forEach(([a, e, b], i) => {
    const righe = e ? aCapo(e, 18) : [];
    g.setEdge(id(a), id(b), {
      righe, labelpos: 'c',
      width: e ? Math.max(...righe.map((r) => largo(r, CE))) + 12 : 0,
      height: righe.length * CE * 1.25 + (e ? 4 : 0),
    }, String(i));
  });
  dagre.layout(g);
  const { width, height } = g.graph();
  const n = (x) => Math.round(x * 10) / 10;
  const scritta = (righe, x, y, corpo) =>
    righe.map((r, i) => `<tspan x="${n(x)}" y="${n(y + (i - (righe.length - 1) / 2) * corpo * 1.25 + corpo * 0.34)}">${esc(r)}</tspan>`).join('');
  const curva = (p) => {
    if (p.length < 3) return `M${p.map((q) => `${n(q.x)} ${n(q.y)}`).join('L')}`;
    let d = `M${n(p[0].x)} ${n(p[0].y)}`;
    for (let i = 1; i < p.length - 2; i++)
      d += `Q${n(p[i].x)} ${n(p[i].y)} ${n((p[i].x + p[i + 1].x) / 2)} ${n((p[i].y + p[i + 1].y) / 2)}`;
    const [u, z] = p.slice(-2);
    return d + `Q${n(u.x)} ${n(u.y)} ${n(z.x)} ${n(z.y)}`;
  };
  const punta = (p) => {
    const z = p.at(-1), u = p.at(-2);
    const a = Math.atan2(z.y - u.y, z.x - u.x), l = 9;
    const q = (d) => `${n(z.x - l * Math.cos(a + d))} ${n(z.y - l * Math.sin(a + d))}`;
    return `M${q(0.45)}L${n(z.x)} ${n(z.y)}L${q(-0.45)}`;
  };
  let linee = '', etichette = '', nodi = '';
  for (const e of g.edges()) {
    const d = g.edge(e);
    linee += `<path class="arco" d="${curva(d.points)}"/><path class="punta" d="${punta(d.points)}"/>`;
    if (d.righe.length)
      etichette += `<rect class="fondo" x="${n(d.x - d.width / 2)}" y="${n(d.y - d.height / 2)}" width="${n(d.width)}" height="${n(d.height)}"/><text class="relazione">${scritta(d.righe, d.x, d.y, CE)}</text>`;
  }
  for (const v of g.nodes()) {
    const d = g.node(v);
    nodi += `<g class="concetto${d.capo ? ' capo' : ''}"><rect x="${n(d.x - d.width / 2)}" y="${n(d.y - d.height / 2)}" width="${n(d.width)}" height="${n(d.height)}" rx="7"/><text>${scritta(d.righe, d.x, d.y, CN)}</text></g>`;
  }
  const lettura = frasi.map((f) => f.filter(Boolean).join(' ')).join('. ');
  return `${avviso}<div class="scorri" tabindex="0"><svg class="concettuale" viewBox="0 0 ${n(width)} ${n(height)}" style="--w:${Math.ceil(width)}px" role="img" aria-label="${esc(lettura)}">${linee}${etichette}${nodi}</svg></div>`;
}
