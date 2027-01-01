import test from 'node:test';
import assert from 'node:assert/strict';
import { archivio, formatta, leggiBib, scriviVoce } from '../src/lib/bib.js';
import { cartellaDi, rendi, rendiRiga, rendiRisorse, senzaSegni, youtube, leggiTest } from '../src/lib/rendi.js';
import { leggiLezione, scriviLezione } from '../src/lib/lezione.js';
import { leggiAlbero } from '../src/lib/mappe.js';

const BIB = `@book{dewey1971, author={Dewey, John}, title={Comunit\\\`{a} e potere}, publisher={La Nuova Italia}, address={Firenze}, year=1971}
@book{dewey1971b, author="John Dewey", title="Altro", year="1971"}
@article{x, author={Rossi, Anna and Bianchi, Ugo and Verdi, Pio}, title={T}, journal={R}, number=2, pages={1--9}, year={2020}}`;
const bib = archivio(BIB);
const r = (s) => rendi(s, { bib, risolvi: (x) => '/immagini/' + x });

test('bibliografia: titolo, editore, città anno', () => {
  assert.equal(formatta(bib.get('dewey1971')), 'Dewey J., <cite>Comunità e potere</cite>, La Nuova Italia, Firenze 1971b.');
  assert.equal(formatta(bib.get('x')), 'Rossi A., Bianchi U., Verdi P., <cite>T</cite>, in «R», n. 2, 2020, pp. 1–9.');
  assert.equal(leggiBib(scriviVoce(leggiBib(BIB)[0]))[0].campi.title, "Comunit\\`{a} e potere");
});
test('citazioni', () => {
  assert.match(r('Come dice @x.').html, />Rossi et al\. 2020<\/a>\./);
  assert.match(r('Vero [vedi @x, p. 3; -@dewey1971b].').html, /\(vedi <a[^>]*>Rossi et al\. 2020<\/a>, p\. 3; <a[^>]*>1971a<\/a>\)/);
  assert.match(r('@x [p. 4] dice').html, />Rossi et al\. 2020<\/a>, p\. 4 dice/);
  assert.deepEqual(r('scrivi a nome@scuola.it').citati.concat(r('scrivi a nome@scuola.it').mancanti), []);
  assert.deepEqual(r('@ignoto').mancanti, ['ignoto']);
  assert.match(r('> Testo\n> — @dewey1971, p. 3').html, /<figcaption><a[^>]*>John Dewey, <cite>Comunità e potere<\/cite><\/a>, p\. 3<\/figcaption>/);
});
test('PDF: il solo nome porta alla cartella dei documenti, gli altri indirizzi restano come sono', () => {
  const p = (s) => rendi(s, { bib, risolvi: (x) => `/${cartellaDi(x)}/${x}` }).html;
  assert.match(p('[Scheda](scheda-1.pdf)'), /<a href="\/documenti\/scheda-1\.pdf" class="documento" target="_blank" rel="noopener">Scheda<\/a>/);
  assert.match(p('::: casa Compito\n[Scheda](a.pdf)\n:::'), /href="\/documenti\/a\.pdf"/);
  assert.match(p('![Foto](foto.jpg)'), /src="\/immagini\/foto\.jpg"/);
  assert.match(p('[A](/a.pdf) [B](https://x.it/b.pdf)'), /<a href="\/a\.pdf">A<\/a> <a href="https:\/\/x\.it\/b\.pdf">B/);
});
test('titolo, sommario e obiettivi: solo la formattazione, e il testo senza segni', () => {
  const s = "L'*Apologia* è **un** ==testo== <b> & 3 * 4 \\*";
  assert.equal(rendiRiga(s), "L'<em>Apologia</em> è <strong>un</strong> <mark>testo</mark> &lt;b&gt; &amp; 3 * 4 *");
  assert.equal(senzaSegni(s), "L'Apologia è un testo <b> & 3 * 4 *");
  assert.equal(rendiRiga('[a](https://x.it) @x costa 5$ # no'), '[a](https://x.it) @x costa 5$ # no');
  assert.equal(rendiRiga('') + senzaSegni(undefined), '');
  const l = leggiLezione(scriviLezione({ ...leggiLezione(''), titolo: '*Apologia*', sommario: '**a**: b\nc', obiettivi: ['==x== y', '*z*'] }));
  assert.deepEqual([l.titolo, l.sommario, l.obiettivi], ['*Apologia*', '**a**: b\nc', ['==x== y', '*z*']]);
});
test('le note non si ripetono dentro i blocchi', () => {
  const h = r('A[^1]\n\n[^1]: nota\n\n> q\n> — @x\n\n```test\n? d\n+ a\n- b\n```').html;
  assert.equal(h.match(/class="note"/g).length, 1);
});
test('video, immagini e HTML', () => {
  assert.deepEqual(youtube('https://youtu.be/YRd0rIqRPUc?t=1m5s'), { id: 'YRd0rIqRPUc', da: 65 });
  assert.equal(youtube('https://example.com/watch?v=YRd0rIqRPUc'), null);
  assert.match(r('https://youtu.be/YRd0rIqRPUc').html, /data-video="YRd0rIqRPUc"/);
  assert.match(r('![alt](a.jpg "Did")').html, /<figcaption>Did/);
  assert.doesNotMatch(r('<script>x</script> [a](javascript:x)').html, /<script|href="javascript/);
  assert.match(r('```concetti\nA<b> -> x -> B\n```').html, /A&lt;b&gt;/);
});
test('test e mappe', () => {
  const d = leggiTest('? Uno\n- a\n+ b\n! perché\n\n? Aperta\n! risposta');
  assert.equal(d.length, 2);
  assert.deepEqual(d[0].opzioni.map((o) => o.giusta), [false, true]);
  assert.equal(d[1].opzioni.length, 0);
  const a = leggiAlbero('R\nA\n  a1\nB');
  assert.deepEqual(a.figli.map((f) => f.testo), ['A', 'B']);
  assert.match(r('::: casa Titolo\ntesto\n:::').html, /riquadro casa.*A casa.*Titolo/s);
});
test('andata e ritorno del file della lezione', () => {
  const l = leggiLezione('---\ntitolo: "A: b"\npercorso: p\nordine: 2\ndata: 2027-01-11\nmio: 1\n---\n\nCiao\n', 'a');
  assert.equal(l.data, '2027-01-11');
  const l2 = leggiLezione(scriviLezione(l), 'a');
  assert.deepEqual(l2, l);
});
test('approfondimenti: in fondo, prima delle note', () => {
  const l = leggiLezione('---\ntitolo: a\napprofondimenti:\n  - opera: x\n    nota: "*bello*"\n  - titolo: S\n    url: https://www.esempio.it/a\n  - titolo: Male\n    url: javascript:x\n---\n\nA[^1]\n\n[^1]: nota\n', 'a');
  assert.deepEqual(leggiLezione(scriviLezione(l), 'a'), l);
  const { html, indice, citati } = rendi(l.testo, { bib, approfondimenti: l.approfondimenti });
  assert.ok(html.indexOf('approfondimenti') < html.indexOf('class="note"'));
  assert.match(html, /<em>bello<\/em>/);
  assert.match(html, /S<\/a> <small>esempio\.it/);
  assert.doesNotMatch(html, /javascript/);
  assert.equal(indice.at(-1).testo, 'Per approfondire');
  assert.deepEqual(citati, []);
  assert.doesNotMatch(r('A').html, /approfondimenti/);
});
test('formule', () => {
  const n = (s) => (r(s).html.match(/class="katex"/g) || []).length;
  assert.equal(n('Se $a^2 + b^2 = c^2$, allora $c > 0$.'), 2);
  assert.match(r('$$\n\\begin{cases} x = 1 \\\\\n- y = 2 \\end{cases}\n$$').html, /<div class="formula scorri"[^>]*><span class="katex-display">/);
  assert.equal(n('Prima\n$$x\n= 1$$\ndopo'), 1);
  assert.match(r('- voce\n\n  $$x$$').html, /<li>.*formula scorri.*<\/li>/s);
  assert.equal(n('```test\n? Quanto fa $2^3$?\n+ $8$\n- $6$\n! $2 \\cdot 2 \\cdot 2$\n```'), 4);
  assert.equal(n('$x_1 * y_1$ e $x_2 * y_2$'), 2);
  assert.equal(n('| a |\n|---|\n| $x$ |'), 1);
  // i prezzi e il codice restano come sono
  for (const s of ['Costa 5$, poi 3$.', 'Da $5 a $10', 'tra $5-$10', 'US$5 o A$6', 'un $ solo', '$$', '\\$x\\$', '`$x$`', 'da 5$ a 10$']) assert.equal(n(s), 0, s);
  // la virgola decimale non lascia spazio
  assert.match(r('$3,14$').html, /<mn>3,14<\/mn>/);
  assert.doesNotMatch(r('$(1, 2)$').html, /<mn>1,2</);
  assert.doesNotMatch(r('$\\sen x + \\MCD(a, b)$').html, /formula-errata/);
  assert.match(r('$\\frac{<b>$').html, /formula-errata[^>]*>\\frac\{&lt;b&gt;</);
  assert.doesNotMatch(r('$\\href{javascript:alert(1)}{x}$').html, /href="javascript/);
  const t = r('## Il caso $x^2$').indice[0];
  assert.equal(t.id, 'il-caso-x-2');
  assert.match(t.html, /^Il caso <span class="katex"/);
});
test('risorse: titolo, sito e nota; gli indirizzi non web non diventano collegamenti', () => {
  assert.equal(rendiRisorse([{ titolo: 'Treccani', url: 'https://www.treccani.it/', nota: 'Una *enciclopedia*.' }]),
    '<li><span class="che"><a href="https://www.treccani.it/" rel="noopener">Treccani</a> <small>treccani.it</small></span><p>Una <em>enciclopedia</em>.</p></li>');
  assert.doesNotMatch(rendiRisorse([{ titolo: 'No', url: 'javascript:alert(1)' }]), /<a/);
  assert.equal(rendiRisorse([]), '');
});
test('testi da leggere: paragrafi e versi numerati, note sotto il testo', () => {
  const p = r('Prima[^a].\n\n::: testo Titolo\nIntro.\n\n> Uno^[Glossa].\n>\n> Due.\n> — @x, p. 1\n:::\n\n[^a]: In fondo.').html;
  assert.match(p, /<section class="testo testo"><p class="etichetta">Testo<\/p><p class="titolo">Titolo<\/p>\s*<p>Intro\.<\/p>/);
  assert.match(p, /<p data-n="1">Uno[\s\S]*<p data-n="2">Due\.<\/p>/);
  assert.match(p, /<section class="glosse">[\s\S]*value="2"[\s\S]*Glossa[\s\S]*<\/section>\s*<\/section>[\s\S]*<section class="note">[\s\S]*value="1"[\s\S]*In fondo/);
  assert.equal(p.match(/Glossa/g).length, 1);
  const v = r('::: versi\n> a\n> *b*\n>\n> c\n> d\n> e\n> — Anonimo\n:::').html;
  assert.equal(v.match(/class="verso"/g).length, 5);
  assert.match(v, /<span class="verso" data-n="5">e<\/span><\/p>/);
  assert.match(v, /<figcaption>Anonimo<\/figcaption>/);
  assert.doesNotMatch(r('::: testo\n> solo\n:::').html, /data-n|glosse/);
});
