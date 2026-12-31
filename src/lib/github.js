// Dialogo con GitHub: legge i contenuti e li scrive con un solo commit per pubblicazione.
export const CARTELLA = 'contenuti/lezioni/';
export const BIB = 'contenuti/bibliografia.bib';
export const SITO = 'contenuti/sito.json';

export class ErroreGitHub extends Error {}
const NON_SCRIVE = 'Il token non può scrivere in questo repository. Su GitHub apri il token e controlla due cose: in «Repository access» deve esserci proprio questo repository, in «Permissions» «Contents» deve essere su «Read and write».';
const MUTO = 'GitHub non risponde. Controlla la connessione: il lavoro resta salvato su questo dispositivo.';

async function chiedi({ token }, query, variables) {
  let r;
  try {
    r = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
  } catch { throw new ErroreGitHub(MUTO); }
  if (r.status === 401) throw new ErroreGitHub('GitHub non riconosce il token. Forse è scaduto: creane uno nuovo e collegalo di nuovo.');
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors) {
    const m = j.errors?.[0]?.message || j.message || `errore ${r.status}`;
    if (/not accessible|permission|forbidden/i.test(m)) throw new ErroreGitHub(NON_SCRIVE);
    if (/could not resolve to a repository/i.test(m)) throw new ErroreGitHub('Repository non trovato. Controlla il nome (utente/repository) e che il token lo comprenda.');
    throw new ErroreGitHub(`GitHub ha risposto: ${m}`);
  }
  return j.data;
}

/**
 * Controlla che il token possa scrivere. Leggere non basta: un repository pubblico lo legge qualunque token.
 * Crea un frammento slegato da tutto, che chiede lo stesso permesso di un commit ma non cambia il sito.
 */
export async function provaScrittura({ token, repo }) {
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${repo}/git/blobs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Oto', encoding: 'utf-8' }),
    });
  } catch { throw new ErroreGitHub(MUTO); }
  if (r.ok) return;
  const m = (await r.json().catch(() => ({}))).message || `errore ${r.status}`;
  if (r.status === 404 || (r.status === 403 && /not accessible|permission|forbidden/i.test(m))) throw new ErroreGitHub(NON_SCRIVE);
  throw new ErroreGitHub(`GitHub ha risposto: ${m}`);
}

const parti = (repo) => { const [o, n] = repo.split('/'); return { o, n }; };

export async function carica(c) {
  const d = await chiedi(c, `query($o:String!,$n:String!){repository(owner:$o,name:$n){
    lez:object(expression:"HEAD:contenuti/lezioni"){...on Tree{entries{name oid object{...on Blob{text}}}}}
    bib:object(expression:"HEAD:${BIB}"){...on Blob{oid text}}
    sito:object(expression:"HEAD:${SITO}"){...on Blob{oid text}}}}`, parti(c.repo));
  const r = d.repository;
  if (!r.sito) throw new ErroreGitHub(`In questo repository manca ${SITO}: non sembra un sito fatto con Oto.`);
  const oid = { [BIB]: r.bib?.oid, [SITO]: r.sito.oid };
  const lezioni = (r.lez?.entries || []).filter((e) => e.name.endsWith('.md')).map((e) => {
    oid[CARTELLA + e.name] = e.oid;
    return { id: e.name.slice(0, -3), testo: e.object.text || '' };
  });
  return { sito: r.sito.text, bib: r.bib?.text || '', lezioni, oid };
}

export const base64 = (testo) => {
  let s = '';
  for (const b of new TextEncoder().encode(testo)) s += String.fromCharCode(b);
  return btoa(s);
};
/** Impronta che Git dà a un file di testo: serve ad accorgersi di modifiche fatte altrove */
export async function impronta(testo) {
  const b = new TextEncoder().encode(testo);
  const t = new TextEncoder().encode(`blob ${b.length}\0`);
  const u = new Uint8Array(t.length + b.length);
  u.set(t); u.set(b, t.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', u))].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/**
 * @param scrivi [{path, contents(base64)}]  @param togli [path]
 * @param noti {path: oid} versioni da cui si è partiti
 * @returns elenco dei file cambiati altrove; se è vuoto, il commit è fatto
 */
export async function pubblica(c, { messaggio, scrivi = [], togli = [], noti = {}, forza = false }) {
  const { o, n } = parti(c.repo);
  const vie = Object.keys(noti);
  const d = await chiedi(c, `query($o:String!,$n:String!${vie.map((_, i) => `,$p${i}:String!`).join('')}){repository(owner:$o,name:$n){
    defaultBranchRef{name target{oid}} ${vie.map((_, i) => `f${i}:object(expression:$p${i}){oid}`).join(' ')}}}`,
    { o, n, ...Object.fromEntries(vie.map((p, i) => [`p${i}`, `HEAD:${p}`])) });
  const r = d.repository;
  if (!forza) {
    const cambiati = vie.filter((p, i) => (r[`f${i}`]?.oid || null) !== (noti[p] || null));
    if (cambiati.length) return cambiati;
  }
  // un file già tolto altrove farebbe fallire il commit
  const daTogliere = togli.filter((p) => !vie.includes(p) || r[`f${vie.indexOf(p)}`]);
  await chiedi(c, 'mutation($i:CreateCommitOnBranchInput!){createCommitOnBranch(input:$i){commit{oid}}}', {
    i: {
      branch: { repositoryNameWithOwner: c.repo, branchName: r.defaultBranchRef.name },
      message: { headline: messaggio },
      expectedHeadOid: r.defaultBranchRef.target.oid,
      fileChanges: { additions: scrivi, deletions: daTogliere.map((path) => ({ path })) },
    },
  });
  return [];
}
