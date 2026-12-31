import test from 'node:test';
import assert from 'node:assert/strict';
import { archivio, formatta, leggiBib, scriviVoce } from '../src/lib/bib.js';
import { rendi, youtube, leggiTest } from '../src/lib/rendi.js';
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
  assert.match(r('Come dice @x.').html, /Rossi et al\. \(2020\)<\/a>\./);
  assert.match(r('Vero [vedi @x, p. 3; -@dewey1971b].').html, /\(vedi <a[^>]*>Rossi et al\. 2020<\/a>, p\. 3; <a[^>]*>1971a<\/a>\)/);
  assert.match(r('@x [p. 4] dice').html, /\(2020, p\. 4\)/);
  assert.deepEqual(r('scrivi a nome@scuola.it').citati.concat(r('scrivi a nome@scuola.it').mancanti), []);
  assert.deepEqual(r('@ignoto').mancanti, ['ignoto']);
  assert.match(r('> Testo\n> — @dewey1971, p. 3').html, /<figcaption><a[^>]*>John Dewey, <cite>Comunità e potere<\/cite><\/a>, p\. 3<\/figcaption>/);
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
